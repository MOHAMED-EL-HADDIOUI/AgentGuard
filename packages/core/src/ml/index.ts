import { promises as fs } from "node:fs";
import path from "node:path";
import type { ScanResult, ScanIssue, DetectorCode, Severity } from "../types.js";

export interface FeatureVector {
  [key: string]: number;
}

export interface MLModel<T> {
  predict(features: FeatureVector): T;
  train(data: { features: FeatureVector; label: T }[]): void;
  save(filePath: string): Promise<void>;
  load(filePath: string): Promise<void>;
}

export class FeatureExtractor {
  static extractFromScanResult(result: ScanResult): FeatureVector {
    const features: FeatureVector = {};

    // Repository characteristics
    features["file_count"] = result.issues.length;
    features["health_score"] = result.healthScore;

    // Issue type distribution
    const issueCounts: Record<string, number> = {};
    for (const issue of result.issues) {
      const code = issue.detectorCode;
      issueCounts[code] = (issueCounts[code] || 0) + 1;
    }

    // Normalize issue counts
    for (const [code, count] of Object.entries(issueCounts)) {
      features[`issue_${code}`] = count;
    }

    // Severity distribution
    const severityCounts: Record<Severity, number> = {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      info: 0
    };
    for (const issue of result.issues) {
      const sev = issue.severity;
      if (sev in severityCounts) {
        severityCounts[sev] = (severityCounts[sev] || 0) + 1;
      }
    }
    for (const [severity, count] of Object.entries(severityCounts)) {
      features[`severity_${severity}`] = count;
    }

    // Issue density features
    const fileCount = Math.max(1, this.estimateFileCount(result));
    features["issues_per_file"] = result.issues.length / fileCount;
    const criticalCount = severityCounts.critical || 0;
    const highCount = severityCounts.high || 0;
    const totalIssues = Math.max(1, result.issues.length);
    features["critical_ratio"] = criticalCount / totalIssues;
    features["high_severity_ratio"] = (criticalCount + highCount) / totalIssues;

    return features;
  }

  private static estimateFileCount(result: ScanResult): number {
    // Simple heuristic: each issue likely affects at least one file
    const uniqueFiles = new Set<string>();
    for (const issue of result.issues) {
      if (issue.filePath) {
        uniqueFiles.add(issue.filePath);
      }
    }
    return Math.max(uniqueFiles.size, result.issues.length);
  }
}

export class DatasetBuilder<T> {
  private features: FeatureVector[] = [];
  private labels: T[] = [];

  addSample(result: ScanResult, label: T): void {
    const features = FeatureExtractor.extractFromScanResult(result);
    this.features.push(features);
    this.labels.push(label);
  }

  getDataset(): { features: FeatureVector[]; labels: T[] } {
    return { features: [...this.features], labels: [...this.labels] };
  }

  clear(): void {
    this.features = [];
    this.labels = [];
  }

  size(): number {
    return this.features.length;
  }
}

export class ModelRegistry {
  private models: Map<string, MLModel<unknown>> = new Map();

  registerModel<T>(name: string, model: MLModel<T>): void {
    this.models.set(name, model);
  }

  getModel<T>(name: string): MLModel<T> | undefined {
    return this.models.get(name) as MLModel<T> | undefined;
  }

  listModels(): string[] {
    return Array.from(this.models.keys());
  }

  async saveAllModels(directory: string): Promise<void> {
    await fs.mkdir(directory, { recursive: true });
    for (const [name, model] of this.models.entries()) {
      await model.save(path.join(directory, `${name}.model`));
    }
  }

  async loadAllModels(directory: string): Promise<void> {
    // Note: In a real implementation, we would need to know the model type to load it properly
    // This is a simplified version that assumes models have a static load method or we know the type
    // For now, we'll just log that we would load models
    console.log(`Would load models from ${directory}`);
    await Promise.resolve(); // Make the linter happy
  }
}

export class ExperimentTracker {
  private experiments: Experiment[] = [];

  startExperiment(name: string, description: string): string {
    const id = crypto.randomUUID?.()
      ? crypto.randomUUID()
      : Math.random().toString(36).substring(2, 11);
    const experiment: Experiment = {
      id,
      name,
      description,
      startTime: new Date().toISOString(),
      endTime: null,
      metrics: {},
      parameters: {},
      status: "running"
    };
    this.experiments.push(experiment);
    return id;
  }

  endExperiment(experimentId: string, metrics: Record<string, number> = {}): void {
    const exp = this.experiments.find((e) => e.id === experimentId);
    if (exp) {
      exp.endTime = new Date().toISOString();
      exp.metrics = { ...exp.metrics, ...metrics };
      exp.status = "completed";
    }
  }

  logParameter(experimentId: string, key: string, value: unknown): void {
    const exp = this.experiments.find((e) => e.id === experimentId);
    if (exp) {
      exp.parameters[key] = value;
    }
  }

  logMetric(experimentId: string, key: string, value: number): void {
    const exp = this.experiments.find((e) => e.id === experimentId);
    if (exp) {
      exp.metrics[key] = value;
    }
  }

  getExperiment(experimentId: string): Experiment | undefined {
    return this.experiments.find((e) => e.id === experimentId);
  }

  listExperiments(): Experiment[] {
    return [...this.experiments];
  }
}

interface Experiment {
  id: string;
  name: string;
  description: string;
  startTime: string;
  endTime: string | null;
  metrics: Record<string, number>;
  parameters: Record<string, unknown>;
  status: "running" | "completed" | "failed";
}

export class FalsePositiveReducer {
  private userFeedback: FeedbackEntry[] = [];
  private weightMatrix: Record<string, number> = {};

  addFeedback(
    issueCode: DetectorCode,
    filePath: string,
    isFalsePositive: boolean,
    context?: unknown
  ): void {
    this.userFeedback.push({
      issueCode,
      filePath,
      isFalsePositive,
      timestamp: new Date().toISOString(),
      context
    });

    // Update weights based on feedback
    this.updateWeights();
  }

  private updateWeights(): void {
    // Simple implementation: decrease weight for consistently false positive issues
    const issueStats: Record<string, { tp: number; fp: number }> = {};

    for (const feedback of this.userFeedback) {
      const issueCode = feedback.issueCode;
      if (!issueStats[issueCode]) {
        issueStats[issueCode] = { tp: 0, fp: 0 };
      }

      if (feedback.isFalsePositive) {
        const fpCount = issueStats[issueCode].fp;
        issueStats[issueCode].fp = (fpCount ?? 0) + 1;
      } else {
        const tpCount = issueStats[issueCode].tp;
        issueStats[issueCode].tp = (tpCount ?? 0) + 1;
      }
    }

    // Calculate weights as precision (tp / (tp + fp))
    for (const [issueCode, stats] of Object.entries(issueStats)) {
      const total = (stats.tp ?? 0) + (stats.fp ?? 0);
      this.weightMatrix[issueCode] = total > 0 ? (stats.tp ?? 0) / total : 0.5;
    }
  }

  adjustSeverity(issue: ScanIssue): ScanIssue {
    const weight = this.weightMatrix[issue.detectorCode] ?? 0.5;

    // Only adjust if we have sufficient feedback
    const feedbackCount = this.userFeedback.filter(
      (f) => f.issueCode === issue.detectorCode
    ).length;
    if (feedbackCount < 5) {
      return issue; // Not enough data to adjust
    }

    // Adjust severity based on false positive likelihood
    const adjustedSeverity = this.adjustSeverityLevel(issue.severity, weight);

    return {
      ...issue,
      severity: adjustedSeverity,
      metadata: {
        ...issue.metadata,
        fp_adjustment: weight,
        original_severity: issue.severity
      }
    };
  }

  private adjustSeverityLevel(severity: string, weight: number): Severity {
    const severityOrder: Severity[] = ["critical", "high", "medium", "low", "info"];
    const index = severityOrder.indexOf(severity as Severity);
    let newIndex: number;

    if (index === -1) {
      // If severity not found, default to 'medium' (index 2)
      newIndex = 2;
    } else {
      // Move down the severity scale based on weight (lower weight = more likely FP)
      const stepsToMove = Math.floor((1 - weight) * severityOrder.length);
      newIndex = Math.max(0, index - stepsToMove);
    }

    // Ensure we don't go out of bounds
    newIndex = Math.min(newIndex, severityOrder.length - 1);

    // Use non-null assertion to tell TypeScript this is safe
    return severityOrder[newIndex]!;
  }

  getFeedbackStats(): Record<
    string,
    { total: number; falsePositives: number; precision: number }
  > {
    const stats: Record<
      string,
      { total: number; falsePositives: number; precision: number }
    > = {};

    for (const feedback of this.userFeedback) {
      const issueCode = feedback.issueCode;
      if (!stats[issueCode]) {
        stats[issueCode] = { total: 0, falsePositives: 0, precision: 0 };
      }

      const current = stats[issueCode].total;
      stats[issueCode].total = (current ?? 0) + 1;
      if (feedback.isFalsePositive) {
        const fpCount = stats[issueCode].falsePositives;
        stats[issueCode].falsePositives = (fpCount ?? 0) + 1;
      }
    }

    for (const [issueCode, data] of Object.entries(stats)) {
      const totalCode = data.total ?? 0;
      const fps = data.falsePositives ?? 0;
      data.precision = totalCode > 0 ? (totalCode - fps) / totalCode : 0.5;
      void issueCode; // used as key
    }

    return stats;
  }
}

export class ContextAwareDetector {
  private contextCache: Map<string, RepositoryContext> = new Map();

  async getContext(repoRoot: string): Promise<RepositoryContext> {
    const cached = this.contextCache.get(repoRoot);
    if (cached && Date.now() - cached.timestamp < 5 * 60 * 1000) {
      // 5 min cache
      return cached;
    }

    const context = await this.analyzeRepositoryContext(repoRoot);
    this.contextCache.set(repoRoot, context);
    return context;
  }

  private async analyzeRepositoryContext(repoRoot: string): Promise<RepositoryContext> {
    // In a real implementation, this would analyze:
    // - Project structure
    // - Dependencies
    // - Build systems
    // - Framework usage
    // - Team size/contributor patterns
    // - Historical issue patterns

    return {
      repoRoot,
      projectType: this.detectProjectType(repoRoot),
      framework: this.detectFramework(repoRoot),
      buildSystem: this.detectBuildSystem(repoRoot),
      language: this.detectPrimaryLanguage(repoRoot),
      size: await this.estimateRepoSize(repoRoot),
      maturity: this.assessMaturity(repoRoot),
      timestamp: Date.now()
    };
  }

  private detectProjectType(repoRoot: string): string {
    // Simplified detection - in reality would check for package.json, pom.xml, etc.
    void repoRoot;
    return "unknown";
  }

  private detectFramework(repoRoot: string): string {
    // Simplified detection
    void repoRoot;
    return "unknown";
  }

  private detectBuildSystem(repoRoot: string): string {
    // Simplified detection
    void repoRoot;
    return "unknown";
  }

  private detectPrimaryLanguage(repoRoot: string): string {
    // Simplified detection
    void repoRoot;
    return "unknown";
  }

  private async estimateRepoSize(repoRoot: string): Promise<number> {
    // Simplified estimation - in reality would count files, lines of code, etc.
    void repoRoot;
    await Promise.resolve();
    return 100; // placeholder
  }

  private assessMaturity(repoRoot: string): string {
    // Simplified assessment - in reality would look at commit frequency, contributor count, etc.
    void repoRoot;
    return "unknown";
  }
}

interface RepositoryContext {
  repoRoot: string;
  projectType: string;
  framework: string;
  buildSystem: string;
  language: string;
  size: number;
  maturity: string;
  timestamp: number;
}

interface FeedbackEntry {
  issueCode: DetectorCode;
  filePath: string;
  isFalsePositive: boolean;
  timestamp: string;
  context?: unknown;
}

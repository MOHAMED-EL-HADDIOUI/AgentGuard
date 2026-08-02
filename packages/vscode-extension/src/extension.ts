import * as vscode from "vscode";

import {
  applyFixes,
  createFixPlan,
  runScan,
  type ScanIssue,
  type ScanResult,
  type Severity
} from "@agentguard/core";

export function activate(context: vscode.ExtensionContext): void {
  const diagnostics = vscode.languages.createDiagnosticCollection("AgentGuard");
  const statusBar = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Left,
    100
  );
  let scanTimer: NodeJS.Timeout | undefined;

  statusBar.command = "agentguard.scan";
  statusBar.tooltip = "Run AgentGuard workspace scan";
  statusBar.text = "$(shield) AgentGuard";
  statusBar.show();

  async function scanWorkspace(showMessage: boolean): Promise<ScanResult | undefined> {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];

    if (!workspaceFolder) {
      if (showMessage) {
        await vscode.window.showWarningMessage("AgentGuard: open a workspace first.");
      }

      return undefined;
    }

    try {
      const result = await runScan({
        root: workspaceFolder.uri.fsPath,
        enableIoBenchmark: false
      });
      updateStatusBar(statusBar, result);
      updateDiagnostics(diagnostics, workspaceFolder, result.issues);

      if (showMessage) {
        await vscode.window.showInformationMessage(
          `AgentGuard health score: ${result.healthScore} (${result.issues.length} issues)`
        );
      }

      return result;
    } catch (error) {
      if (showMessage) {
        await vscode.window.showErrorMessage(
          `AgentGuard scan failed: ${error instanceof Error ? error.message : String(error)}`
        );
      }

      return undefined;
    }
  }

  const scanCommand = vscode.commands.registerCommand("agentguard.scan", async () => {
    await scanWorkspace(true);
  });
  const fixCommand = vscode.commands.registerCommand("agentguard.fix", async () => {
    const result = await scanWorkspace(false);

    if (!result) {
      return;
    }

    const plan = createFixPlan(result);
    const safeActions = plan.actions.filter((action) => action.safety === "safe");
    const confirmationActions = plan.actions.filter(
      (action) => action.safety === "confirmation-required"
    );
    const approvedActions = [...safeActions];

    if (confirmationActions.length > 0) {
      const choice = await vscode.window.showWarningMessage(
        `AgentGuard found ${confirmationActions.length} fixes that modify or remove files.`,
        { modal: true },
        "Apply"
      );

      if (choice === "Apply") {
        approvedActions.push(...confirmationActions);
      }
    }

    const fixes = await applyFixes({
      root: result.root,
      actions: approvedActions,
      confirm: true
    });

    await scanWorkspace(false);
    await vscode.window.showInformationMessage(
      `AgentGuard applied ${fixes.filter((fix) => fix.status === "applied").length} fixes.`
    );
  });
  const codeActions = vscode.languages.registerCodeActionsProvider(
    { scheme: "file" },
    {
      provideCodeActions(_document, _range, context) {
        if (
          !context.diagnostics.some((diagnostic) => diagnostic.source === "AgentGuard")
        ) {
          return [];
        }

        const action = new vscode.CodeAction(
          "Apply AgentGuard fixes",
          vscode.CodeActionKind.QuickFix
        );
        action.command = {
          command: "agentguard.fix",
          title: "Apply AgentGuard fixes"
        };
        action.isPreferred = true;
        return [action];
      }
    },
    {
      providedCodeActionKinds: [vscode.CodeActionKind.QuickFix]
    }
  );
  const saveWatcher = vscode.workspace.onDidSaveTextDocument(() => {
    if (scanTimer) {
      clearTimeout(scanTimer);
    }

    scanTimer = setTimeout(() => {
      void scanWorkspace(false);
    }, 750);
  });

  context.subscriptions.push(
    diagnostics,
    statusBar,
    scanCommand,
    fixCommand,
    codeActions,
    saveWatcher
  );

  context.subscriptions.push({
    dispose() {
      if (scanTimer) {
        clearTimeout(scanTimer);
      }
    }
  });

  void scanWorkspace(false);
}

export function deactivate(): void {
  return;
}

function updateStatusBar(statusBar: vscode.StatusBarItem, result: ScanResult): void {
  statusBar.text = `$(shield) AgentGuard ${result.healthScore}`;
  statusBar.tooltip = `${result.issues.length} AgentGuard issues in this workspace`;

  if (result.healthScore >= 90) {
    statusBar.backgroundColor = undefined;
    return;
  }

  statusBar.backgroundColor = new vscode.ThemeColor(
    result.healthScore >= 70
      ? "statusBarItem.warningBackground"
      : "statusBarItem.errorBackground"
  );
}

function updateDiagnostics(
  collection: vscode.DiagnosticCollection,
  workspaceFolder: vscode.WorkspaceFolder,
  issues: ScanIssue[]
): void {
  const diagnosticsByUri = new Map<string, vscode.Diagnostic[]>();

  for (const issue of issues) {
    if (!issue.filePath) {
      continue;
    }

    const uri = vscode.Uri.joinPath(workspaceFolder.uri, ...issue.filePath.split("/"));
    const diagnostic = new vscode.Diagnostic(
      new vscode.Range(0, 0, 0, 1),
      `${issue.title}: ${issue.message}`,
      toDiagnosticSeverity(issue.severity)
    );
    diagnostic.code = issue.code;
    diagnostic.source = "AgentGuard";

    const key = uri.toString();
    const entries = diagnosticsByUri.get(key) ?? [];
    entries.push(diagnostic);
    diagnosticsByUri.set(key, entries);
  }

  collection.clear();

  for (const [uri, diagnostics] of diagnosticsByUri.entries()) {
    collection.set(vscode.Uri.parse(uri), diagnostics);
  }
}

function toDiagnosticSeverity(severity: Severity): vscode.DiagnosticSeverity {
  if (severity === "critical" || severity === "high") {
    return vscode.DiagnosticSeverity.Error;
  }

  if (severity === "medium") {
    return vscode.DiagnosticSeverity.Warning;
  }

  if (severity === "low") {
    return vscode.DiagnosticSeverity.Information;
  }

  return vscode.DiagnosticSeverity.Hint;
}

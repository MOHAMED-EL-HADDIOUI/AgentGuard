import { describe, expect, it, vi, beforeEach } from "vitest";

const { mockScan, mockCreateFixPlan, mockApplyFixes } = vi.hoisted(() => ({
  mockScan: vi.fn(),
  mockCreateFixPlan: vi.fn(),
  mockApplyFixes: vi.fn()
}));

vi.mock("vscode", () => ({
  languages: {
    createDiagnosticCollection: vi.fn(() => ({
      clear: vi.fn(),
      set: vi.fn()
    })),
    registerCodeActionsProvider: vi.fn(() => ({ dispose: vi.fn() }))
  },
  window: {
    createStatusBarItem: vi.fn(() => ({
      show: vi.fn(),
      command: undefined,
      tooltip: undefined,
      text: undefined,
      backgroundColor: undefined,
      dispose: vi.fn()
    })),
    showWarningMessage: vi.fn().mockResolvedValue(undefined),
    showInformationMessage: vi.fn().mockResolvedValue(undefined),
    showErrorMessage: vi.fn().mockResolvedValue(undefined)
  },
  commands: {
    registerCommand: vi.fn(() => ({ dispose: vi.fn() }))
  },
  workspace: {
    workspaceFolders: [],
    onDidSaveTextDocument: vi.fn(() => ({ dispose: vi.fn() }))
  },
  StatusBarAlignment: { Left: 1, Right: 2 },
  ThemeColor: vi.fn((c: string) => c),
  Uri: {
    parse: vi.fn((s: string) => ({ toString: () => s })),
    joinPath: vi.fn(() => ({ toString: () => "file:///mock" }))
  },
  Diagnostic: vi.fn(),
  Range: vi.fn(),
  DiagnosticSeverity: { Error: 0, Warning: 1, Information: 2, Hint: 3 },
  CodeAction: vi.fn(() => ({ command: undefined, isPreferred: false })),
  CodeActionKind: { QuickFix: { value: "quickfix" } },
  ExtensionContext: vi.fn()
}));

vi.mock("@agentguard/core", () => ({
  runScan: mockScan,
  createFixPlan: mockCreateFixPlan,
  applyFixes: mockApplyFixes
}));

import * as vscode from "vscode";
import { activate, deactivate } from "../src/extension.js";

function createMockContext() {
  return {
    subscriptions: { push: vi.fn() }
  } as unknown as vscode.ExtensionContext;
}

describe("VSCode extension behavior", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (vscode.workspace as unknown as { workspaceFolders: unknown[] }).workspaceFolders =
      [];
  });

  it("deactivate returns void", () => {
    const result = deactivate();
    expect(result).toBeUndefined();
  });

  it("activate registers scan and fix commands", () => {
    activate(createMockContext());
    const calls = (vscode.commands.registerCommand as ReturnType<typeof vi.fn>).mock
      .calls;
    const names = calls.map((c: unknown[]) => c[0]);
    expect(names).toContain("agentguard.scan");
    expect(names).toContain("agentguard.fix");
  });

  it("activate creates status bar with correct alignment", () => {
    activate(createMockContext());
    expect(vscode.window.createStatusBarItem).toHaveBeenCalledWith(
      vscode.StatusBarAlignment.Left,
      100
    );
  });

  it("activate creates diagnostic collection named AgentGuard", () => {
    activate(createMockContext());
    expect(vscode.languages.createDiagnosticCollection).toHaveBeenCalledWith(
      "AgentGuard"
    );
  });

  it("activate registers a code action provider", () => {
    activate(createMockContext());
    expect(vscode.languages.registerCodeActionsProvider).toHaveBeenCalled();
  });

  it("activate subscribes to onDidSaveTextDocument", () => {
    activate(createMockContext());
    expect(vscode.workspace.onDidSaveTextDocument).toHaveBeenCalled();
  });

  it("activate pushes disposables to context.subscriptions", () => {
    const ctx = createMockContext();
    activate(ctx);
    expect(ctx.subscriptions.push).toHaveBeenCalled();
  });

  it("activate returns early when no workspace folder exists", async () => {
    mockScan.mockResolvedValue({ root: "/t", healthScore: 100, issues: [] });
    activate(createMockContext());
    await new Promise((r) => setTimeout(r, 10));
    expect(mockScan).not.toHaveBeenCalled();
  });
});

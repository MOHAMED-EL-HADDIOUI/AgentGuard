import { agentConfigDetector } from "./agentConfig.js";
import { antivirusDetector } from "./antivirus.js";
import { brokenSymlinksDetector } from "./brokenSymlinks.js";
import { caseSensitivityDetector } from "./caseSensitivity.js";
import { cloudSyncDetector } from "./cloudSync.js";
import { diskIoDetector } from "./diskIo.js";
import { envDriftDetector } from "./envDrift.js";
import { filePermissionsDetector } from "./filePermissions.js";
import { gitHooksDetector } from "./gitHooks.js";
import { lineEndingsDetector } from "./lineEndings.js";
import { lockfileDriftDetector } from "./lockfileDrift.js";
import { monorepoStructureDetector } from "./monorepoStructure.js";
import { pathSafetyDetector } from "./pathSafety.js";
import { pythonEnvDetector } from "./pythonEnv.js";
import { secretsDetector } from "./secrets.js";
import { staleBuildCacheDetector } from "./staleBuildCache.js";
import { toolingVersionDetector } from "./toolingVersions.js";
import { wslBoundaryDetector } from "./wslBoundary.js";

import type { Detector } from "../types.js";

export const allDetectors: Detector[] = [
  cloudSyncDetector,
  wslBoundaryDetector,
  gitHooksDetector,
  lineEndingsDetector,
  lockfileDriftDetector,
  pythonEnvDetector,
  secretsDetector,
  brokenSymlinksDetector,
  filePermissionsDetector,
  pathSafetyDetector,
  monorepoStructureDetector,
  agentConfigDetector,
  diskIoDetector,
  caseSensitivityDetector,
  antivirusDetector,
  staleBuildCacheDetector,
  envDriftDetector,
  toolingVersionDetector
];

export const phaseOneDetectors: Detector[] = [
  cloudSyncDetector,
  wslBoundaryDetector,
  gitHooksDetector,
  lineEndingsDetector,
  lockfileDriftDetector,
  secretsDetector,
  brokenSymlinksDetector,
  staleBuildCacheDetector
];

export {
  agentConfigDetector,
  antivirusDetector,
  brokenSymlinksDetector,
  caseSensitivityDetector,
  cloudSyncDetector,
  diskIoDetector,
  envDriftDetector,
  filePermissionsDetector,
  gitHooksDetector,
  lineEndingsDetector,
  lockfileDriftDetector,
  monorepoStructureDetector,
  pathSafetyDetector,
  pythonEnvDetector,
  secretsDetector,
  staleBuildCacheDetector,
  toolingVersionDetector,
  wslBoundaryDetector
};

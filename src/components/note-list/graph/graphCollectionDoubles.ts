import { vi } from "vitest";
import { GraphCanvasStub } from "./GraphCanvasStub";

/** Test doubles for the Tauri bridge and a canvas stub for JSDOM. */
export const invoke = vi.fn();
export const tauriModule = { invoke };
export const canvasModule = { default: GraphCanvasStub };

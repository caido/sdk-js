import { BaseError } from "./base.js";

import type { AIErrorReason } from "@/types/index.js";

export class AIUserError extends BaseError {
  readonly __typename = "AIUserError";
  readonly code: string;
  readonly reason: AIErrorReason;

  constructor(code: string, reason: AIErrorReason, message: string) {
    super(message);
    this.code = code;
    this.reason = reason;
  }
}

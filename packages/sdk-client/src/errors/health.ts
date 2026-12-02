import { BaseError } from "./base.js";

/**
 * Error thrown when the instance is not ready after exhausting all retry attempts.
 */
export class InstanceNotReadyError extends BaseError {
  readonly __typename = "InstanceNotReadyError";
  readonly attempts: number;

  constructor(attempts: number) {
    super(`Instance not ready after ${attempts} attempts`);
    this.attempts = attempts;
  }
}

/**
 * Error thrown when the instance runs a Caido version older than the SDK supports.
 */
export class UnsupportedVersionError extends BaseError {
  readonly __typename = "UnsupportedVersionError";
  readonly version: string;
  readonly minimumVersion: string;

  constructor(version: string, minimumVersion: string) {
    super(
      `Caido ${version} is not supported, this SDK requires Caido ${minimumVersion} or newer`,
    );
    this.version = version;
    this.minimumVersion = minimumVersion;
  }
}

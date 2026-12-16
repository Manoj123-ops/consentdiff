export class ConsentDiffError extends Error {
  public readonly code: string;

  constructor(message: string, code = "CONSENTDIFF_ERROR", options?: ErrorOptions) {
    super(message, options);
    this.name = "ConsentDiffError";
    this.code = code;
  }
}

export class ConsentDiffConfigError extends ConsentDiffError {
  public readonly issues: string[];

  constructor(message: string, issues: string[] = [], options?: ErrorOptions) {
    super(message, "CONFIG_ERROR", options);
    this.name = "ConsentDiffConfigError";
    this.issues = issues;
  }
}

export class ConsentDiffSecurityError extends ConsentDiffError {
  constructor(message: string, options?: ErrorOptions) {
    super(message, "SECURITY_ERROR", options);
    this.name = "ConsentDiffSecurityError";
  }
}

export class ConsentDiffValidationError extends ConsentDiffError {
  public readonly issues: string[];

  constructor(message: string, issues: string[] = [], options?: ErrorOptions) {
    super(message, "VALIDATION_ERROR", options);
    this.name = "ConsentDiffValidationError";
    this.issues = issues;
  }
}

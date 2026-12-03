export class AuthHttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "AuthHttpError";
  }
}

export class WhatsAppDeliveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WhatsAppDeliveryError";
  }
}

export class EmailDeliveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmailDeliveryError";
  }
}

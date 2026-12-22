package com.nexuscore.payment.domain.exception;

public class IdempotencyKeyConflictException extends RuntimeException {
    public IdempotencyKeyConflictException() {
        super("Idempotency key was already used for a different payment request");
    }
}

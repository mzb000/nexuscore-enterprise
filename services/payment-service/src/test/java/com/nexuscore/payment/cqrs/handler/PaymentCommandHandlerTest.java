package com.nexuscore.payment.cqrs.handler;

import com.nexuscore.payment.cqrs.command.AuthorizePaymentCommand;
import com.nexuscore.payment.domain.exception.IdempotencyKeyConflictException;
import com.nexuscore.payment.domain.model.Payment;
import com.nexuscore.payment.domain.model.PaymentStatus;
import com.nexuscore.payment.domain.repository.PaymentRepository;
import com.nexuscore.payment.infrastructure.kafka.PaymentEventProducer;
import com.nexuscore.payment.security.AESGCMEncryptionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class PaymentCommandHandlerTest {

    private static final UUID ORDER_ID = UUID.randomUUID();

    private PaymentRepository repository;
    private PaymentEventProducer events;
    private PaymentCommandHandler handler;

    @BeforeEach
    void setUp() {
        repository = mock(PaymentRepository.class);
        events = mock(PaymentEventProducer.class);
        when(repository.save(any(Payment.class))).thenAnswer(call -> call.getArgument(0));
        handler = new PaymentCommandHandler(repository, new AESGCMEncryptionService("0f".repeat(32)), events);
    }

    private static AuthorizePaymentCommand command(String customerId, String idempotencyKey) {
        return new AuthorizePaymentCommand(
            ORDER_ID, customerId, new BigDecimal("10.00"), "USD", "CREDIT_CARD", "tok_test", idempotencyKey);
    }

    @Test
    void authorizesEncryptsAndPublishes() {
        Payment payment = handler.handle(command("cust-1", "key-1"));

        assertEquals(PaymentStatus.AUTHORIZED, payment.getStatus());
        assertNotEquals("tok_test", payment.getEncryptedPaymentToken());
        verify(events).publishPaymentAuthorized(any());
    }

    @Test
    void blankIdempotencyKeyIsTreatedAsMissing() {
        Payment payment = handler.handle(command("cust-1", "  "));

        assertNull(payment.getIdempotencyKey());
        verify(repository, never()).findByIdempotencyKey(any());
    }

    @Test
    void repeatedRequestReturnsExistingPaymentWithoutSecondEvent() {
        Payment existing = handler.handle(command("cust-1", "key-1"));
        when(repository.findByIdempotencyKey("key-1")).thenReturn(Optional.of(existing));

        assertSame(existing, handler.handle(command("cust-1", "key-1")));
        verify(events, times(1)).publishPaymentAuthorized(any());
    }

    @Test
    void keyReusedByAnotherCustomerIsRejected() {
        Payment existing = handler.handle(command("cust-1", "key-1"));
        when(repository.findByIdempotencyKey("key-1")).thenReturn(Optional.of(existing));

        assertThrows(IdempotencyKeyConflictException.class, () -> handler.handle(command("cust-2", "key-1")));
    }
}

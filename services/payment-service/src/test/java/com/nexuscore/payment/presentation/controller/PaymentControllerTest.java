package com.nexuscore.payment.presentation.controller;

import com.nexuscore.payment.cqrs.handler.PaymentCommandHandler;
import com.nexuscore.payment.cqrs.handler.PaymentQueryHandler;
import com.nexuscore.payment.domain.exception.IdempotencyKeyConflictException;
import com.nexuscore.payment.domain.model.Payment;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(PaymentController.class)
class PaymentControllerTest {

    private static final String BODY = """
        {"orderId":"7f0c1f8e-3f0a-4c43-9c0b-2f8d4bb7b001","customerId":"cust-1","amount":10,
         "currency":"USD","paymentMethod":"CREDIT_CARD","rawPaymentToken":"tok_test"}
        """;

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private PaymentCommandHandler commandHandler;

    @MockitoBean
    private PaymentQueryHandler queryHandler;

    private static Payment payment() {
        return new Payment(UUID.randomUUID(), "cust-1", BigDecimal.TEN, "USD", "CREDIT_CARD", "ciphertext", null);
    }

    @Test
    void responseNeverContainsThePaymentToken() throws Exception {
        Payment authorized = payment();
        authorized.markAuthorized("TXN-1");
        when(commandHandler.handle(any())).thenReturn(authorized);

        mvc.perform(post("/api/v1/payments/authorize").contentType(MediaType.APPLICATION_JSON).content(BODY))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.status").value("AUTHORIZED"))
            .andExpect(jsonPath("$.encryptedPaymentToken").doesNotExist());
    }

    @Test
    void failedPaymentIsNotReportedAsCreated() throws Exception {
        Payment failed = payment();
        failed.markFailed("Payment gateway unavailable");
        when(commandHandler.handle(any())).thenReturn(failed);

        mvc.perform(post("/api/v1/payments/authorize").contentType(MediaType.APPLICATION_JSON).content(BODY))
            .andExpect(status().isServiceUnavailable());
    }

    @Test
    void idempotencyConflictReturns409() throws Exception {
        when(commandHandler.handle(any())).thenThrow(new IdempotencyKeyConflictException());

        mvc.perform(post("/api/v1/payments/authorize").contentType(MediaType.APPLICATION_JSON).content(BODY))
            .andExpect(status().isConflict());
    }

    @Test
    void invalidBodyReturns400() throws Exception {
        mvc.perform(post("/api/v1/payments/authorize").contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isBadRequest());
    }
}

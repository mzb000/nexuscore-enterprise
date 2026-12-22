package com.nexuscore.payment.security;

import org.junit.jupiter.api.Test;

import java.util.HexFormat;

import static org.junit.jupiter.api.Assertions.*;

class AESGCMEncryptionServiceTest {

    private static String createTestKeyHex() {
        byte[] keyBytes = new byte[32];
        for (int i = 0; i < keyBytes.length; i++) {
            keyBytes[i] = (byte) (i + 1);
        }
        return HexFormat.of().formatHex(keyBytes);
    }

    @Test
    void encryptAndDecryptRoundTripSucceeds() {
        AESGCMEncryptionService service = new AESGCMEncryptionService(createTestKeyHex());
        String original = "tok_nexus_card_4242";

        String encrypted = service.encrypt(original);
        assertNotNull(encrypted);
        assertNotEquals(original, encrypted);
        assertEquals(original, service.decrypt(encrypted));
    }

    @Test
    void missingOrShortKeyIsRejected() {
        assertThrows(IllegalStateException.class, () -> new AESGCMEncryptionService(""));
        assertThrows(IllegalStateException.class, () -> new AESGCMEncryptionService("0f".repeat(16)));
    }

    @Test
    void nullInputsReturnNullSafely() {
        AESGCMEncryptionService service = new AESGCMEncryptionService(createTestKeyHex());
        assertNull(service.encrypt(null));
        assertNull(service.decrypt(null));
    }

    @Test
    void tamperedCiphertextThrowsException() {
        AESGCMEncryptionService service = new AESGCMEncryptionService(createTestKeyHex());
        String encrypted = service.encrypt("sensitive-token");
        String tampered = encrypted.substring(0, encrypted.length() - 2) + "AA";

        assertThrows(RuntimeException.class, () -> service.decrypt(tampered));
    }
}

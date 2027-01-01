package com.akashgpt.saasprint.controller;

import com.akashgpt.saasprint.repository.UserRepo;
import com.akashgpt.saasprint.service.FileUploadService;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.messaging.simp.user.SimpUser;
import org.springframework.messaging.simp.user.SimpUserRegistry;
import org.springframework.messaging.simp.user.SimpSession;
import org.springframework.messaging.simp.user.SimpSubscription;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class FileControllerTest {
    private final SimpMessagingTemplate messaging = mock(SimpMessagingTemplate.class);
    private final FileUploadService uploadService = mock(FileUploadService.class);
    private final UserRepo userRepo = mock(UserRepo.class);
    private final SimpUserRegistry userRegistry = mock(SimpUserRegistry.class);
    private final com.akashgpt.saasprint.service.JobService jobs = mock(com.akashgpt.saasprint.service.JobService.class);
    private final com.akashgpt.saasprint.service.PublicUploadService uploads = mock(com.akashgpt.saasprint.service.PublicUploadService.class);
    private final FileController controller = new FileController(messaging, uploadService, userRegistry, jobs, uploads, userRepo);
    private final UUID shopId = UUID.randomUUID();
    private final UUID qrId = UUID.randomUUID();
    private final MockMultipartFile file = new MockMultipartFile(
            "file", "sample.txt", "text/plain", new byte[]{1});

    @Test
    void includesTheTrimmedNoteAndFileBytesInTheShopsNotification() throws Exception {
        stubConnectedShop();

        controller.uploadFile(new MockMultipartFile[]{file}, shopId, qrId, "  Aman\nPrint 2 copies  ");

        var notification = org.mockito.ArgumentCaptor.forClass(
                com.akashgpt.saasprint.model.request.FileNotification.class);
        verify(messaging).convertAndSend(org.mockito.ArgumentMatchers.eq("/topic/user/" + shopId),
                notification.capture());
        assertEquals("Aman\nPrint 2 copies", notification.getValue().getNote());
        assertEquals("sample.txt", notification.getValue().getFileName());
        assertEquals(file.getSize(), notification.getValue().getFileSize());
        assertEquals(file.getBytes(), notification.getValue().getFileData());
        verify(uploadService, org.mockito.Mockito.never()).uploadFile(file);
    }

    @Test
    void allowsMissingAndBlankNotes() throws Exception {
        stubConnectedShop();

        controller.uploadFile(new MockMultipartFile[]{file}, shopId, qrId, null);
        controller.uploadFile(new MockMultipartFile[]{file}, shopId, qrId, " \t ");
        var captor = org.mockito.ArgumentCaptor.forClass(
                com.akashgpt.saasprint.model.request.FileNotification.class);
        verify(messaging, org.mockito.Mockito.times(2)).convertAndSend(
                org.mockito.ArgumentMatchers.eq("/topic/user/" + shopId), captor.capture());
        assertNull(captor.getAllValues().get(0).getNote());
        assertNull(captor.getAllValues().get(1).getNote());
    }

    @Test
    void rejectsAnOversizedNoteBeforeTransferringTheFile() {
        assertThrows(IllegalArgumentException.class,
                () -> controller.uploadFile(new MockMultipartFile[]{file}, shopId, qrId, "a".repeat(301)));
        verifyNoInteractions(uploadService, messaging);
    }

    @Test
    void doesNotAcceptFilesWhenTheShopIsOffline() {
        when(uploads.resolve(qrId)).thenReturn(new com.akashgpt.saasprint.service.PublicUploadService.Destination(qrId, shopId, "Shop"));
        when(userRegistry.getUser(shopId.toString())).thenReturn(null);
        assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> controller.uploadFile(new MockMultipartFile[]{file}, shopId, qrId, null));
        verifyNoInteractions(messaging, jobs);
        org.mockito.Mockito.verify(uploadService, org.mockito.Mockito.never()).readDocument(file);
    }

    private void stubConnectedShop() throws Exception {
        when(uploads.resolve(qrId)).thenReturn(new com.akashgpt.saasprint.service.PublicUploadService.Destination(qrId, shopId, "Shop"));
        var job = new com.akashgpt.saasprint.model.db.PrintJob();
        job.setId(UUID.randomUUID()); job.setCollectionCode("P0001"); job.setFileCount(1);
        when(jobs.create(shopId, 1)).thenReturn(job);
        var user = mock(SimpUser.class);
        var owner = new com.akashgpt.saasprint.model.db.User(); owner.setId(shopId);
        when(userRepo.findById(shopId)).thenReturn(java.util.Optional.of(owner));
        when(user.getPrincipal()).thenReturn(new com.akashgpt.saasprint.config.WebSocketConfig.ShopSession(shopId, 0, java.time.Instant.now().plusSeconds(60)));
        var session = mock(SimpSession.class);
        var subscription = mock(SimpSubscription.class);
        when(userRegistry.getUser(shopId.toString())).thenReturn(user);
        when(user.getSessions()).thenReturn(Set.of(session));
        when(session.getSubscriptions()).thenReturn(Set.of(subscription));
        when(subscription.getDestination()).thenReturn("/topic/user/" + shopId);
        when(uploadService.readDocument(file)).thenReturn(file.getBytes());
    }
}

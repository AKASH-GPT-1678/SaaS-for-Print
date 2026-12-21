package com.akashgpt.saasprint.controller;

import com.akashgpt.saasprint.config.SecurityConfig;
import com.akashgpt.saasprint.filter.JwtFilter;
import com.akashgpt.saasprint.impl.QRServiceImpl;
import com.akashgpt.saasprint.service.JwtService;
import com.akashgpt.saasprint.service.MyUserDetailService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(QRController.class)
@Import({SecurityConfig.class, JwtFilter.class})
class QRPriceControllerTest {
    @Autowired MockMvc mvc;
    @MockitoBean QRServiceImpl qrService;
    @MockitoBean JwtService jwtService;
    @MockitoBean MyUserDetailService userDetailsService;

    @Test void configuredPriceIsPublicWhileQrManagementRequiresSignIn() throws Exception {
        when(qrService.price()).thenReturn(new QRServiceImpl.Price(1250, "INR"));

        mvc.perform(get("/qr/pricing"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.amountPaise").value(1250))
            .andExpect(jsonPath("$.currency").value("INR"));
        mvc.perform(get("/qr")).andExpect(status().isUnauthorized());
        mvc.perform(post("/qr/orders")).andExpect(status().isUnauthorized());
    }
}

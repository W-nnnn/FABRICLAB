package com.fabriclab.store;

import com.fabriclab.store.security.CsrfService;
import com.fabriclab.store.service.CaptchaService;
import com.fabriclab.store.service.RegistrationService;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** 用独立会员验证真实模板与路由，事务结束后不保留会员、订单或库存更改。 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@EnabledIfEnvironmentVariable(named = "MYSQL_PASSWORD", matches = ".+")
class StorefrontJourneyIntegrationTest {
    @Autowired MockMvc web;
    @Autowired JdbcTemplate db;
    @Autowired CsrfService csrf;
    @Autowired CaptchaService captchas;
    @Autowired RegistrationService registration;

    private String render(String uri, String name, String lang, MockHttpSession session) throws Exception {
        return render(uri, name, lang, session, java.util.Map.of());
    }

    private String render(String uri, String name, String lang, MockHttpSession session,
                          java.util.Map<String, Object> flash) throws Exception {
        var request = get(uri).session(session).param("lang", lang);
        if (!flash.isEmpty()) request.flashAttrs(flash);
        String body = web.perform(request)
                .andExpect(status().isOk()).andExpect(view().name(name)).andReturn()
                .getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertTrue(body.contains("data-view=\"" + name + "\""), name);
        assertTrue(body.contains("/js/atelier.js"), name);
        assertFalse(body.contains("??"), name);
        assertTrue(body.contains("lang=\"" + lang), name);
        assertEquals(1, body.split("/js/atelier\\.js", -1).length - 1, name);
        assertFalse(body.contains(" style=\""), name + " should use its own stylesheet");
        if (Boolean.getBoolean("fl.proof")) {
            var output = java.nio.file.Path.of("target", "proof", lang);
            java.nio.file.Files.createDirectories(output);
            var snapshot = body.replaceAll("(?is)<input[^>]*name=\"_csrf\"[^>]*>", "")
                    .replaceAll("edition_[a-z0-9-]{12}", lang.equals("en") ? "Lin" : "林晓")
                    .replace("13800000000", "138****0000");
            java.nio.file.Files.writeString(output.resolve(name + ".html"), snapshot);
        }
        return body;
    }

    @ParameterizedTest
    @ValueSource(strings = {"zh", "en"})
    void signedInShoppingPagesRemainConnected(String lang) throws Exception {
        String database = db.queryForObject("SELECT DATABASE()", String.class);
        assertTrue(database != null && database.toLowerCase().endsWith("test"));
        String user = "edition_" + UUID.randomUUID().toString().substring(0, 12);
        String password = "A7!" + UUID.randomUUID().toString().substring(0, 16);
        var captcha = captchas.generate();
        registration.register(user, password, password, captcha.token(), captcha.code());
        MockHttpSession guest = new MockHttpSession();
        var login = web.perform(post("/signon").session(guest).param("_csrf", csrf.token(guest))
                        .param("username", user).param("password", password).param("returnTo", "/orders"))
                .andExpect(redirectedUrl("/orders")).andReturn();
        MockHttpSession session = (MockHttpSession) login.getRequest().getSession(false);
        assertNotNull(session);
        String member = render("/orders", "orders", lang, session);
        assertTrue(member.contains("pane-profile") && member.contains("pane-settings"));
        assertTrue(render("/cart", "cart", lang, session).contains("class=\"empty\""));
        render("/service?ask=1", "service", lang, session);
        var submitted = web.perform(post("/service/threads").session(session).param("_csrf", csrf.token(session))
                        .param("category", "FABRIC").param("sku", "FL-LS-01")
                        .param("subject", lang.equals("en") ? "Washed linen care" : "水洗亚麻怎么护理？")
                        .param("body", lang.equals("en") ? "Can I wash it by hand?" : "这件衬衫可以手洗吗？"))
                .andExpect(status().is3xxRedirection()).andReturn();
        String enquiry = submitted.getResponse().getRedirectedUrl();
        assertNotNull(enquiry);
        assertTrue(enquiry.matches("/service\\?thread=[0-9]+"));
        String thread = enquiry.substring(enquiry.indexOf('=') + 1);
        String dialogue = render(enquiry, "service", lang, session, submitted.getFlashMap());
        assertTrue(dialogue.contains(lang.equals("en") ? "Enquiry sent." : "咨询已提交"));
        assertTrue(dialogue.indexOf("care-thread-head") < dialogue.indexOf("class=\"care-feedback\""));
        assertTrue(dialogue.indexOf("class=\"care-feedback\"") < dialogue.indexOf("class=\"svc-thread svc-thread--brief\""));
        assertTrue(dialogue.contains("/service/threads/" + thread + "/reply"));
        assertTrue(dialogue.contains("/service/threads/" + thread + "/close"));
        Long id = db.queryForObject("SELECT MIN(id) FROM product WHERE status='ON_SALE' AND stock > 1", Long.class);
        assertNotNull(id);
        web.perform(post("/cart/add").session(session).param("_csrf", csrf.token(session))
                .param("productId", id.toString()).param("quantity", "2")).andExpect(status().is3xxRedirection());
        String bag = render("/cart", "cart", lang, session);
        assertTrue(bag.contains("data-reset-bag") && bag.contains("data-qty") && bag.contains("href=\"/checkout\""));
        String checkout = render("/checkout", "checkout", lang, session);
        assertTrue(checkout.contains("form=\"receiver\"") && checkout.contains("/checkout/submit"));
        String record = web.perform(post("/checkout/submit").session(session).param("_csrf", csrf.token(session))
                        .param("receiverName", "测试收件人").param("receiverPhone", "13800000000")
                        .param("receiverAddress", "测试地址 1 号"))
                .andExpect(status().is3xxRedirection()).andReturn().getResponse().getRedirectedUrl();
        assertNotNull(record);
        assertTrue(record.matches("/orders/[0-9]+"));
        assertTrue(render(record, "order", lang, session).contains(record + "/payment"));
        assertTrue(render("/orders", "orders", lang, session).contains(record + "/payment"));
        assertTrue(render(record + "/payment", "payment", lang, session).contains(record + "/payment/fail"));
    }
}

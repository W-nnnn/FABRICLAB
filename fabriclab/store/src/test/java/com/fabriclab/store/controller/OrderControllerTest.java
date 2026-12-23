package com.fabriclab.store.controller;

import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.fabriclab.store.entity.SalesOrder;
import com.fabriclab.store.entity.SalesOrderItem;
import com.fabriclab.store.entity.StoreUser;
import com.fabriclab.store.exception.NotFoundException;
import com.fabriclab.store.mapper.StoreUserMapper;
import com.fabriclab.store.model.CurrentUser;
import com.fabriclab.store.model.OrderStatus;
import com.fabriclab.store.security.CsrfService;
import com.fabriclab.store.service.BrandService;
import com.fabriclab.store.service.CartService;
import com.fabriclab.store.service.CurrentUserService;
import com.fabriclab.store.service.OrderService;
import com.fabriclab.store.service.OrderService.OrderDetail;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.matchesPattern;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.view;

/**
 * 我的订单列表、详情与取消（FR-O-03、FR-O-04）：五状态与订单号参数、
 * 非法参数 400、越权 404、取消后回详情。
 */
@WebMvcTest(OrderController.class)
class OrderControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private BrandService brandService;

    @MockitoBean
    private OrderService orderService;

    @MockitoBean
    private CartService cartService;

    @MockitoBean
    private CsrfService csrfService;

    @MockitoBean
    private CurrentUserService currentUserService;

    @MockitoBean
    private StoreUserMapper storeUserMapper;

    private MockHttpSession session;

    @BeforeEach
    void setUp() {
        session = new MockHttpSession();
        // 登录会话带口令散列指纹；后台重置口令后该请求会被判定为凭证已变
        session.setAttribute(CurrentUserService.KEY_CREDENTIAL_TAG, CurrentUserService.credentialTag("$2a$10$AZQW9H0zzpstWCih7ev.rubTNT2spCFm8iydr01pdtiTnxJpA1A76"));
        when(currentUserService.from(session)).thenReturn(new CurrentUser(1L, "alice", "Alice"));
        StoreUser enabled = new StoreUser();
        enabled.setId(1L);
        enabled.setRole("CUSTOMER");
        enabled.setStatus("ENABLED");
        enabled.setPasswordHash("$2a$10$AZQW9H0zzpstWCih7ev.rubTNT2spCFm8iydr01pdtiTnxJpA1A76");
        lenient().when(storeUserMapper.selectById(1L)).thenReturn(enabled);
        lenient().when(brandService.brand()).thenReturn("FABRICLAB");
        lenient().when(brandService.tagline()).thenReturn("未染");
    }

    private SalesOrder order(long id, String status) {
        SalesOrder order = new SalesOrder();
        order.setId(id);
        order.setOrderNo("FL20260101000000000001");
        order.setUserId(1L);
        order.setStatus(status);
        order.setTotalAmount(new BigDecimal("456.00"));
        order.setReceiverName("林未");
        order.setReceiverPhone("13800001234");
        order.setReceiverAddress("上海市静安区某路 1 号");
        order.setCreatedAt(LocalDateTime.of(2026, 1, 1, 10, 0));
        return order;
    }

    @Test
    void listRendersOrdersWithStatusLabelsAndFilters() throws Exception {
        Page<SalesOrder> page = new Page<>(1, 10);
        page.setRecords(List.of(order(7L, "PENDING_PAYMENT"), order(8L, "CANCELLED")));
        page.setTotal(2);
        when(orderService.list(eq(1L), any())).thenReturn(page);

        mockMvc.perform(get("/orders").session(session))
                .andExpect(status().isOk())
                .andExpect(view().name("orders"))
                .andExpect(content().string(containsString("FL20260101000000000001")))
                .andExpect(content().string(containsString("待支付")))
                .andExpect(content().string(containsString("已取消")))
                .andExpect(content().string(containsString("输入完整订单号")));
    }

    @Test
    void listShowsEmptyStateWhenNoOrderMatches() throws Exception {
        Page<SalesOrder> page = new Page<>(1, 10);
        page.setRecords(List.of());
        page.setTotal(0);
        when(orderService.list(eq(1L), any())).thenReturn(page);

        mockMvc.perform(get("/orders").session(session).param("orderNo", "FL0000"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("没有匹配该订单号的订单")));
    }

    @Test
    void invalidStatusParamReturns400() throws Exception {
        mockMvc.perform(get("/orders").session(session).param("status", "DELIVERING"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void invalidPageSizeReturns400() throws Exception {
        mockMvc.perform(get("/orders").session(session).param("size", "100"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void detailRendersSnapshotAndActions() throws Exception {
        SalesOrder order = order(7L, "PENDING_PAYMENT");
        when(orderService.detail(1L, "7")).thenReturn(new OrderDetail(
                order, List.of(item()), OrderStatus.PENDING_PAYMENT));

        mockMvc.perform(get("/orders/7").session(session))
                .andExpect(status().isOk())
                .andExpect(view().name("order"))
                .andExpect(content().string(containsString("亚麻衬衫")))
                .andExpect(content().string(containsString("应付")))
                .andExpect(content().string(containsString("取消订单")))
                .andExpect(content().string(containsString("立即支付")));
    }

    @Test
    void detailOfOtherUserReturns404() throws Exception {
        when(orderService.detail(1L, "9"))
                .thenThrow(new NotFoundException("内容不存在", "内容不存在或已被移除"));

        mockMvc.perform(get("/orders/9").session(session))
                .andExpect(status().isNotFound())
                .andExpect(content().string(containsString("内容不存在")));
    }

    @Test
    void cancelRedirectsBackToDetail() throws Exception {
        mockMvc.perform(post("/orders/7/cancel").session(session).param("_csrf", "token"))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/orders/7"));
        verify(orderService).cancel(1L, "7");
    }

    @ParameterizedTest
    @EnumSource(value = OrderStatus.class, names = {"PAID", "SHIPPED", "COMPLETED"})
    void paidStatesExposeDemoInvoiceAndRenderOrderSnapshots(OrderStatus state) throws Exception {
        SalesOrder order = mockPaidOrder(state);
        when(orderService.detail(1L, "7")).thenReturn(new OrderDetail(order, List.of(item()), state));

        mockMvc.perform(get("/orders/7").session(session))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("href=\"/orders/7/invoice-demo\"")))
                .andExpect(content().string(containsString("生成电子发票（演示）")));

        mockMvc.perform(get("/orders/7/invoice-demo").session(session).param("amount", "0.01"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(view().name("order-invoice-demo"))
                .andExpect(content().string(containsString("电子发票演示单")))
                .andExpect(content().string(containsString("仅供演示 · 非税务凭证 · 不可报销")))
                .andExpect(content().string(containsString("打印 / 另存为 PDF")))
                .andExpect(content().string(containsString("onclick=\"window.print()\"")))
                .andExpect(content().string(containsString("FL20260101000000000001")))
                .andExpect(content().string(containsString("2026-01-01 10:05")))
                .andExpect(content().string(containsString("亚麻衬衫")))
                .andExpect(content().string(containsString("¥ 199.00")))
                .andExpect(content().string(containsString("¥ 398.00")))
                .andExpect(content().string(containsString("¥ 456.00")))
                .andExpect(content().string(not(containsString("¥ 0.01"))))
                .andExpect(content().string(not(containsString(order.getPaymentNo()))))
                .andExpect(content().string(not(containsString(order.getReceiverPhone()))));
    }

    @ParameterizedTest
    @CsvSource({
            "PENDING_PAYMENT, 完成模拟支付后才可生成演示单。",
            "CANCELLED, 订单已取消，无法生成演示单。"
    })
    void nonPaidStatesShowDisabledActionAndRejectDirectRequest(OrderStatus state, String reason) throws Exception {
        SalesOrder order = mockPaidOrder(state);
        when(orderService.detail(1L, "7")).thenReturn(new OrderDetail(order, List.of(item()), state));
        assertInvoiceUnavailable(reason);
    }

    @ParameterizedTest
    @ValueSource(strings = {"method", "number", "time"})
    void paidOrderWithoutCompleteMockCredentialsIsNotEligible(String missing) throws Exception {
        SalesOrder order = mockPaidOrder(OrderStatus.PAID);
        switch (missing) {
            case "method" -> order.setPaymentMethod("OTHER");
            case "number" -> order.setPaymentNo(" ");
            case "time" -> order.setPaidAt(null);
        }
        when(orderService.detail(1L, "7")).thenReturn(new OrderDetail(order, List.of(item()), OrderStatus.PAID));
        assertInvoiceUnavailable("订单缺少有效的模拟支付凭证，无法生成演示单。");
    }

    @Test
    void demoInvoiceOfOtherUserIsNotFound() throws Exception {
        when(orderService.detail(1L, "9"))
                .thenThrow(new NotFoundException("内容不存在", "内容不存在或已被移除"));
        mockMvc.perform(get("/orders/9/invoice-demo").session(session))
                .andExpect(status().isNotFound())
                .andExpect(content().string(not(containsString("电子发票演示单"))));
        verify(orderService).detail(1L, "9");
        verifyNoMoreInteractions(orderService);
    }

    @Test
    void guestCannotReadDemoInvoice() throws Exception {
        mockMvc.perform(get("/orders/7/invoice-demo"))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/signon?returnTo=%2Forders%2F7%2Finvoice-demo"));
        verifyNoInteractions(orderService);
    }

    @Test
    void staleSessionCredentialCannotReadDemoInvoice() throws Exception {
        session.setAttribute(CurrentUserService.KEY_CREDENTIAL_TAG, "old-credential-tag");
        mockMvc.perform(get("/orders/7/invoice-demo").session(session))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/signon?returnTo=%2Forders%2F7%2Finvoice-demo"));
        verifyNoInteractions(orderService);
    }

    @Test
    void englishDemoInvoiceRetainsTheNonTaxWarning() throws Exception {
        SalesOrder order = mockPaidOrder(OrderStatus.PAID);
        when(orderService.detail(1L, "7")).thenReturn(new OrderDetail(order, List.of(item()), OrderStatus.PAID));

        mockMvc.perform(get("/orders/7/invoice-demo").session(session).param("lang", "en"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Electronic invoice demo sheet")))
                .andExpect(content().string(containsString("Not a tax document · Not valid for reimbursement")));
    }

    private void assertInvoiceUnavailable(String reason) throws Exception {
        mockMvc.perform(get("/orders/7").session(session))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("生成电子发票（演示）")))
                .andExpect(content().string(matchesPattern(
                        "(?s).*<button[^>]*order-invoice-button[^>]*\\bdisabled\\b[^>]*>.*")))
                .andExpect(content().string(containsString(reason)))
                .andExpect(content().string(not(containsString("href=\"/orders/7/invoice-demo\""))));
        mockMvc.perform(get("/orders/7/invoice-demo").session(session))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/orders/7#order-invoice"))
                .andExpect(content().string(not(containsString("电子发票演示单"))));
    }

    private SalesOrder mockPaidOrder(OrderStatus state) {
        SalesOrder order = order(7L, state.name());
        order.setPaymentMethod("MOCK");
        order.setPaymentNo("MOCK-DEMO-PAYMENT-7");
        order.setPaidAt(order.getCreatedAt().plusMinutes(5));
        return order;
    }

    private SalesOrderItem item() {
        SalesOrderItem item = new SalesOrderItem();
        item.setOrderId(7L);
        item.setProductId(21L);
        item.setSkuSnapshot("FL-000-01");
        item.setProductNameSnapshot("亚麻衬衫");
        item.setCoverImageSnapshot("images/demo.jpg");
        item.setUnitPrice(new BigDecimal("199.00"));
        item.setQuantity(2);
        item.setLineAmount(new BigDecimal("398.00"));
        return item;
    }
}

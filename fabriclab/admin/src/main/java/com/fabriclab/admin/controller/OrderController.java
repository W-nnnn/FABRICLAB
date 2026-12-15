package com.fabriclab.admin.controller;

import com.fabriclab.admin.exception.BusinessException;
import com.fabriclab.admin.exception.NotFoundException;
import com.fabriclab.admin.model.OrderPage;
import com.fabriclab.admin.model.OrderQuery;
import com.fabriclab.admin.model.OrderView;
import com.fabriclab.admin.model.PageSize;
import com.fabriclab.admin.model.ReceiverForm;
import com.fabriclab.admin.service.AdminOrderService;
import org.springframework.context.MessageSource;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
import org.springframework.web.util.UriComponentsBuilder;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.BiConsumer;

/**
 * 订单管理（UC-A8、UC-A9、UC-A10）：全站查单、修改收货信息、发货与受限删除。
 * 列表 GET 整页刷新；三个写动作各自独立提交并走 PRG，提示只出现一次。
 */
@Controller
@RequestMapping("/admin/orders")
public class OrderController {

    private static final String CONSOLE = "/admin/console";

    private final AdminOrderService orderService;
    private final MessageSource messages;

    public OrderController(AdminOrderService orderService, MessageSource messages) {
        this.orderService = orderService;
        this.messages = messages;
    }

    private String t(String key) {
        return messages.getMessage(key, null, key, LocaleContextHolder.getLocale());
    }

    @GetMapping({"", "/"})
    public String list(@RequestParam(required = false) String kw,
                       @RequestParam(required = false) String status,
                       @RequestParam(required = false) Integer page,
                       @RequestParam(required = false) Long userId,
                       jakarta.servlet.http.HttpServletRequest request,
                       jakarta.servlet.http.HttpServletResponse response,
                       Model model) {
        PageSize.remember(response, request);
        OrderQuery q = OrderQuery.of(kw, status, page, PageSize.resolve(request));
        OrderPage result = userId == null ? orderService.page(q) : orderService.page(q, userId);
        if (q.page() > result.pages()) {
            q = OrderQuery.of(q.kw(), q.status(), result.pages(), result.size());
            result = userId == null ? orderService.page(q) : orderService.page(q, userId);
        }
        model.addAttribute("userId", userId);
        model.addAttribute("result", result);
        model.addAttribute("kw", q.kw());
        model.addAttribute("status", q.status());
        model.addAttribute("currentPage", result.page());
        model.addAttribute("pageSize", result.size());
        return "orders";
    }

    @GetMapping("/{orderNo}")
    public String detail(@PathVariable String orderNo, @RequestParam Map<String, String> params, Model model) {
        OrderView view = orderService.view(orderNo);
        model.addAttribute("o", view);
        model.addAttribute("userId", view.buyerId());
        UriComponentsBuilder back = UriComponentsBuilder.fromPath("/admin/orders");
        Map<String, String> values = new LinkedHashMap<>();
        preserveQueue(params, (key, value) -> {
            back.queryParam(key, "{" + key + "}");
            values.put(key, value);
        });
        boolean fromConsole = CONSOLE.equals(params.get("returnTo"));
        model.addAttribute("fromConsole", fromConsole);
        model.addAttribute("returnTo", fromConsole ? CONSOLE : back.encode().buildAndExpand(values).toUriString());
        model.addAttribute("queueKw", params.get("kw"));
        model.addAttribute("queueStatus", params.get("status"));
        model.addAttribute("queuePage", params.get("page"));
        model.addAttribute("queueSize", params.get("size"));
        model.addAttribute("queueUserId", params.get("userId"));
        return "order-detail";
    }

    @PostMapping("/{orderNo}/receiver")
    public String updateReceiver(@PathVariable String orderNo,
                                 @RequestParam(required = false) String receiverName,
                                 @RequestParam(required = false) String receiverPhone,
                                 @RequestParam(required = false) String receiverAddress,
                                 @RequestParam Map<String, String> params, RedirectAttributes ra) {
        try {
            orderService.updateReceiver(new ReceiverForm(orderNo, receiverName, receiverPhone,
                    receiverAddress));
            ra.addFlashAttribute("notice", t("admin.ok.order.receiverUpdated"));
        } catch (BusinessException | NotFoundException e) {
            ra.addFlashAttribute("notice", e.getMessage());
            ra.addFlashAttribute("noticeKind", "err");
        }
        return redirectToDetail(orderNo, params, ra);
    }

    @PostMapping("/{orderNo}/ship")
    public String ship(@PathVariable String orderNo, @RequestParam Map<String, String> params, RedirectAttributes ra) {
        try {
            orderService.ship(orderNo);
            ra.addFlashAttribute("notice", t("admin.ok.order.shipped"));
            if ("queue".equals(params.get("source"))) {
                preserveQueue(params, ra::addAttribute);
                return "redirect:/admin/orders";
            }
        } catch (BusinessException | NotFoundException e) {
            ra.addFlashAttribute("notice", e.getMessage());
            ra.addFlashAttribute("noticeKind", "err");
        }
        return redirectToDetail(orderNo, params, ra);
    }

    @PostMapping("/{orderNo}/delete")
    public String delete(@PathVariable String orderNo, @RequestParam Map<String, String> params, RedirectAttributes ra) {
        try {
            orderService.delete(orderNo);
            ra.addFlashAttribute("notice", t("admin.ok.order.deleted"));
            if (CONSOLE.equals(params.get("returnTo"))) {
                return "redirect:" + CONSOLE;
            }
            preserveQueue(params, ra::addAttribute);
            return "redirect:/admin/orders";
        } catch (BusinessException | NotFoundException e) {
            ra.addFlashAttribute("notice", e.getMessage());
            ra.addFlashAttribute("noticeKind", "err");
            return redirectToDetail(orderNo, params, ra);
        }
    }

    private String redirectToDetail(String orderNo, Map<String, String> params, RedirectAttributes ra) {
        preserveQueue(params, ra::addAttribute);
        if (CONSOLE.equals(params.get("returnTo"))) {
            ra.addAttribute("returnTo", CONSOLE);
        }
        ra.addAttribute("orderNo", orderNo);
        return "redirect:/admin/orders/{orderNo}";
    }

    private void preserveQueue(Map<String, String> params, BiConsumer<String, String> target) {
        for (String key : List.of("kw", "status", "page", "size", "userId")) {
            String value = params.get(key);
            if (value != null && !value.isBlank()) {
                target.accept(key, value);
            }
        }
    }
}

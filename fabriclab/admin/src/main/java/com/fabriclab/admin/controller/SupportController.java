package com.fabriclab.admin.controller;

import com.fabriclab.admin.exception.BusinessException;
import com.fabriclab.admin.exception.NotFoundException;
import com.fabriclab.admin.model.AdminUser;
import com.fabriclab.admin.model.PageSize;
import com.fabriclab.admin.model.ServicePage;
import com.fabriclab.admin.model.ServiceQuery;
import com.fabriclab.admin.service.AdminSessionService;
import com.fabriclab.admin.service.AdminSupportService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.springframework.context.MessageSource;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

/**
 * 客服咨询管理（后台）：列表、详情、回复、关闭与重开。
 * /admin/** 由 AdminAuthInterceptor 统一检查 ADMIN 身份；全部写操作 POST + CSRF + PRG，
 * 失败提示保留已输入的回复草稿并就近标红，不丢内容。
 */
@Controller
@RequestMapping("/admin/service")
public class SupportController {

    private static final String LIST = "/admin/service";
    private static final String CONSOLE = "/admin/console";

    private final AdminSupportService supportService;
    private final AdminSessionService sessionService;
    private final MessageSource messages;

    public SupportController(AdminSupportService supportService, AdminSessionService sessionService,
                             MessageSource messages) {
        this.supportService = supportService;
        this.sessionService = sessionService;
        this.messages = messages;
    }

    private String t(String key) {
        return messages.getMessage(key, null, key, LocaleContextHolder.getLocale());
    }

    @GetMapping({"", "/"})
    public String list(@RequestParam(required = false) String kw,
                       @RequestParam(required = false) String status,
                       @RequestParam(required = false) Integer page,
                       HttpServletRequest request, HttpServletResponse response, Model model) {
        PageSize.remember(response, request);
        ServiceQuery q = ServiceQuery.of(kw, status, page, PageSize.resolve(request));
        ServicePage result = supportService.page(q);
        if (q.page() > result.pages()) {
            q = ServiceQuery.of(q.kw(), q.status(), result.pages(), result.size());
            result = supportService.page(q);
        }
        model.addAttribute("result", result);
        model.addAttribute("openRows", result.rows().stream().filter(row -> AdminSupportService.OPEN.equals(row.status())).toList());
        model.addAttribute("handledRows", result.rows().stream().filter(row -> !AdminSupportService.OPEN.equals(row.status())).toList());
        model.addAttribute("kw", q.kw());
        model.addAttribute("status", q.status());
        model.addAttribute("currentPage", result.page());
        model.addAttribute("pageSize", result.size());
        model.addAttribute("listUrl", UriComponentsBuilder.fromPath(LIST)
                .queryParam("kw", "{kw}").queryParam("status", "{status}")
                .queryParam("size", result.size()).queryParam("page", result.page())
                .encode().buildAndExpand(q.kw(), q.status()).toUriString());
        return "support";
    }

    @GetMapping("/{id}")
    public String detail(@PathVariable String id,
                         @RequestParam(required = false) String returnTo, Model model) {
        long threadId = parseId(id);
        model.addAttribute("view", supportService.view(threadId));
        URI back = safeReturn(returnTo);
        String kw = queueKeyword(back);
        ServicePage pending = supportService.page(ServiceQuery.of(kw, "open", 1, 6));
        model.addAttribute("returnTo", back.toString());
        model.addAttribute("fromConsole", CONSOLE.equals(back.toString()));
        model.addAttribute("pendingKw", kw);
        model.addAttribute("pendingTotal", pending.total());
        model.addAttribute("pendingRows", pending.rows().stream().filter(row -> row.id() != threadId).limit(5).toList());
        return "support-detail";
    }

    @PostMapping("/{id}/reply")
    public String reply(@PathVariable String id,
                        @RequestParam(required = false) String body,
                        @RequestParam(required = false) String returnTo,
                        @RequestParam(defaultValue = "false") boolean continueQueue,
                        HttpSession session, RedirectAttributes ra) {
        long threadId = parseId(id);
        String back = "redirect:/admin/service/" + threadId + suffix(returnTo);
        AdminUser admin = sessionService.from(session);
        if (admin == null) {
            return "redirect:/admin/signon";
        }
        try {
            supportService.reply(threadId, admin, body);
        } catch (BusinessException | NotFoundException e) {
            ra.addFlashAttribute("notice", e.getMessage());
            ra.addFlashAttribute("noticeKind", "err");
            ra.addFlashAttribute("replyError", e.getMessage());
            ra.addFlashAttribute("replyDraft", body);
            return back;
        }
        ra.addFlashAttribute("notice", t("admin.svc.ok.replied"));
        ra.addFlashAttribute("noticeKind", "ok");
        if (!continueQueue) {
            return back;
        }
        URI list = safeReturn(returnTo);
        ServicePage pending = supportService.page(ServiceQuery.of(queueKeyword(list), "open", 1, 2));
        return pending.rows().stream().filter(row -> row.id() != threadId).findFirst()
                .map(row -> "redirect:/admin/service/" + row.id() + suffix(returnTo))
                .orElse("redirect:" + list);
    }

    @PostMapping("/{id}/close")
    public String close(@PathVariable String id,
                        @RequestParam(required = false) String returnTo, RedirectAttributes ra) {
        long threadId = parseId(id);
        boolean changed = supportService.close(threadId);
        ra.addFlashAttribute("notice", changed ? t("admin.svc.ok.closed") : t("admin.svc.warn.alreadyClosed"));
        ra.addFlashAttribute("noticeKind", changed ? "ok" : "err");
        return "redirect:/admin/service/" + threadId + suffix(returnTo);
    }

    @PostMapping("/{id}/reopen")
    public String reopen(@PathVariable String id,
                         @RequestParam(required = false) String returnTo, RedirectAttributes ra) {
        long threadId = parseId(id);
        boolean changed = supportService.reopen(threadId);
        ra.addFlashAttribute("notice", changed ? t("admin.svc.ok.reopened") : t("admin.svc.warn.notClosed"));
        ra.addFlashAttribute("noticeKind", changed ? "ok" : "err");
        return "redirect:/admin/service/" + threadId + suffix(returnTo);
    }

    /** 接受精确的控制台路径，或带有筛选参数的咨询列表地址。 */
    private URI safeReturn(String raw) {
        if (CONSOLE.equals(raw)) {
            return URI.create(CONSOLE);
        }
        if (raw != null && !raw.isBlank()) {
            try {
                URI uri = URI.create(raw);
                if (!uri.isAbsolute() && uri.getRawAuthority() == null && uri.getRawFragment() == null
                        && (LIST.equals(uri.getRawPath()) || (LIST + "/").equals(uri.getRawPath()))) {
                    return uri;
                }
            } catch (IllegalArgumentException ignored) {
                return URI.create(LIST);
            }
        }
        return URI.create(LIST);
    }

    private String queueKeyword(URI back) {
        String query = back.getRawQuery();
        if (query != null) {
            for (String param : query.split("&")) {
                if (param.startsWith("kw=")) {
                    return ServiceQuery.of(URLDecoder.decode(param.substring(3), StandardCharsets.UTF_8),
                            "open", 1, 6).kw();
                }
            }
        }
        return "";
    }

    private String suffix(String raw) {
        String back = safeReturn(raw).toString();
        return LIST.equals(back) ? "" : "?returnTo=" + URLEncoder.encode(back, StandardCharsets.UTF_8);
    }

    private long parseId(String raw) {
        try {
            return Long.parseLong(raw.trim());
        } catch (RuntimeException e) {
            throw new NotFoundException("内容不存在", "咨询不存在或已被移除");
        }
    }
}

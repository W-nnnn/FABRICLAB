package com.fabriclab.admin.controller;

import com.fabriclab.admin.exception.BusinessException;
import com.fabriclab.admin.exception.NotFoundException;
import com.fabriclab.admin.model.PageSize;
import com.fabriclab.admin.model.UserForm;
import com.fabriclab.admin.model.UserPage;
import com.fabriclab.admin.model.UserQuery;
import com.fabriclab.admin.model.UserView;
import com.fabriclab.admin.service.AdminUserService;
import org.springframework.context.MessageSource;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * 顾客账号（UC-A7）：列表筛选分页、资料修改、口令重置、启停。
 * 三个动作各自独立提交，不混在保存里；全部走 PRG，提示只出现一次。
 */
@Controller
@RequestMapping("/admin/users")
public class UserController {

    private static final String LIST = "/admin/users";
    private static final int KEYWORD_LIMIT = 120;

    private final AdminUserService userService;
    private final MessageSource messages;

    public UserController(AdminUserService userService, MessageSource messages) {
        this.userService = userService;
        this.messages = messages;
    }

    private String t(String key) {
        return messages.getMessage(key, null, key, LocaleContextHolder.getLocale());
    }

    @GetMapping({"", "/"})
    public String list(@RequestParam(required = false) String kw,
                       @RequestParam(required = false) String status,
                       @RequestParam(required = false) Integer page,
                       jakarta.servlet.http.HttpServletRequest request,
                       jakarta.servlet.http.HttpServletResponse response,
                       Model model) {
        PageSize.remember(response, request);
        String keyword = kw == null ? "" : kw.trim();
        if (keyword.length() > KEYWORD_LIMIT || keyword.codePoints().anyMatch(Character::isISOControl)) {
            keyword = "";
        }
        UserQuery q = UserQuery.of(keyword, filterStatus(status), page, PageSize.resolve(request));
        UserPage result = userService.page(q);
        if (result.page() > result.pages()) {
            result = userService.page(UserQuery.of(q.kw(), q.status(), result.pages(), result.size()));
        }
        model.addAttribute("result", result);
        model.addAttribute("kw", q.kw());
        model.addAttribute("status", q.status());
        model.addAttribute("currentPage", result.page());
        model.addAttribute("pageSize", result.size());
        model.addAttribute("returnTo", listPath(q.kw(), q.status(), result.page(), result.size()));
        model.addAttribute("initialPassword", AdminUserService.INITIAL_PASSWORD);
        return "users";
    }

    @GetMapping("/{id}")
    public String detail(@PathVariable long id, @RequestParam(required = false) String returnTo, Model model) {
        detailModel(model, userService.view(id), userService.form(id), safeReturn(returnTo));
        return "user-detail";
    }

    private void detailModel(Model model, UserView view, UserForm form, String returnTo) {
        model.addAttribute("u", view);
        model.addAttribute("form", form);
        model.addAttribute("returnTo", returnTo);
        model.addAttribute("initialPassword", AdminUserService.INITIAL_PASSWORD);
    }

    @PostMapping("/{id}")
    public String save(@PathVariable long id,
                       @RequestParam(required = false) String username,
                       @RequestParam(required = false) String role,
                       @RequestParam(required = false) String displayName,
                       @RequestParam(required = false) String email,
                       @RequestParam(required = false) String phone,
                       @RequestParam(required = false) String returnTo,
                       Model model, RedirectAttributes ra) {
        String back = safeReturn(returnTo);
        try {
            userService.update(id, new UserForm(id, username, role, displayName, email, phone));
            ra.addFlashAttribute("notice", t("admin.ok.user.updated"));
            return detailRedirect(id, back, ra);
        } catch (BusinessException e) {
            UserView view = userService.view(id);
            detailModel(model, view, new UserForm(id, view.username(), view.role(),
                    displayName, email, phone), back);
            model.addAttribute("error", e.getMessage());
            return "user-detail";
        }
    }

    @PostMapping("/{id}/password")
    public String resetPassword(@PathVariable long id,
                                @RequestParam(required = false) String returnTo,
                                @RequestParam(required = false) String origin,
                                RedirectAttributes ra) {
        try {
            userService.resetPassword(id);
            ra.addFlashAttribute("notice", t("admin.ok.user.reset"));
            ra.addFlashAttribute("noticeKind", "ok");
        } catch (BusinessException | NotFoundException e) {
            ra.addFlashAttribute("notice", e.getMessage());
            ra.addFlashAttribute("noticeKind", "err");
        }
        return actionRedirect(id, origin, returnTo, ra);
    }

    @PostMapping("/batch")
    public String batch(@RequestParam(required = false) List<Long> ids,
                        @RequestParam(required = false) String target,
                        @RequestParam(required = false) String returnTo,
                        RedirectAttributes ra) {
        String back = "redirect:" + safeReturn(returnTo);
        if (ids == null || ids.isEmpty()) {
            ra.addFlashAttribute("notice", t("admin.err.user.noneSelected"));
            ra.addFlashAttribute("noticeKind", "err");
            return back;
        }
        if (!AdminUserService.ENABLED.equalsIgnoreCase(target) && !AdminUserService.DISABLED.equalsIgnoreCase(target)) {
            ra.addFlashAttribute("notice", t("admin.office.badAction"));
            ra.addFlashAttribute("noticeKind", "err");
            return back;
        }
        int changed = 0, unchanged = 0, rejected = 0;
        for (Long id : new LinkedHashSet<>(ids)) {
            if (id == null || id < 1) {
                rejected++;
                continue;
            }
            try {
                if (userService.setStatus(id, target)) changed++;
                else unchanged++;
            } catch (BusinessException | NotFoundException ignored) { rejected++; }
        }
        ra.addFlashAttribute("notice", t("admin.office.batchProcessed") + ": " + changed
                + " · " + t("admin.office.batchUnchanged") + ": " + unchanged
                + " · " + t("admin.office.batchRejected") + ": " + rejected);
        if (rejected > 0) ra.addFlashAttribute("noticeKind", "err");
        return back;
    }

    @PostMapping("/{id}/status")
    public String setStatus(@PathVariable long id, @RequestParam(required = false) String target,
                            @RequestParam(required = false) String returnTo,
                            @RequestParam(required = false) String origin,
                            RedirectAttributes ra) {
        try {
            if (!AdminUserService.ENABLED.equalsIgnoreCase(target) && !AdminUserService.DISABLED.equalsIgnoreCase(target)) {
                throw new BusinessException(t("admin.office.badAction"));
            }
            boolean changed = userService.setStatus(id, target);
            if (changed) {
                ra.addFlashAttribute("notice", AdminUserService.DISABLED.equalsIgnoreCase(target)
                        ? t("admin.ok.user.disabled") : t("admin.ok.user.enabled"));
            } else {
                ra.addFlashAttribute("notice",
                        t("admin.err.user.statusSame") + " · " + userService.currentStatusLabel(id));
                ra.addFlashAttribute("noticeKind", "err");
            }
        } catch (BusinessException | NotFoundException e) {
            ra.addFlashAttribute("notice", e.getMessage());
            ra.addFlashAttribute("noticeKind", "err");
        }
        return actionRedirect(id, origin, returnTo, ra);
    }

    private String actionRedirect(long id, String origin, String returnTo, RedirectAttributes ra) {
        String back = safeReturn(returnTo);
        boolean fromList = "list".equals(origin) || (origin == null && returnTo != null);
        return fromList ? "redirect:" + back : detailRedirect(id, back, ra);
    }

    private String detailRedirect(long id, String back, RedirectAttributes ra) {
        if (!LIST.equals(back)) ra.addAttribute("returnTo", back);
        return "redirect:" + LIST + "/" + id;
    }

    private static String filterStatus(String value) {
        if (value == null) return "all";
        return switch (value.trim().toLowerCase(Locale.ROOT)) {
            case "enabled" -> "enabled";
            case "disabled" -> "disabled";
            default -> "all";
        };
    }

    private static String listPath(String kw, String status, int page, Integer size) {
        StringBuilder path = new StringBuilder(LIST).append('?');
        if (!kw.isEmpty()) path.append("kw=").append(URLEncoder.encode(kw, StandardCharsets.UTF_8)).append('&');
        path.append("status=").append(status).append("&page=").append(page);
        if (size != null) path.append("&size=").append(size);
        return path.toString();
    }

    static String safeReturn(String raw) {
        if (raw == null || raw.length() > 4096) return LIST;
        try {
            URI uri = URI.create(raw);
            if (uri.isAbsolute() || uri.getRawAuthority() != null || !LIST.equals(uri.getRawPath())
                    || uri.getRawFragment() != null || uri.getRawQuery() == null) return LIST;
            String kw = "", status = "all";
            int page = 1;
            Integer size = null;
            Set<String> seen = new HashSet<>();
            for (String part : uri.getRawQuery().split("&", -1)) {
                int separator = part.indexOf('=');
                if (separator < 1) return LIST;
                String key = part.substring(0, separator);
                if (!seen.add(key)) return LIST;
                String value = URLDecoder.decode(part.substring(separator + 1), StandardCharsets.UTF_8);
                switch (key) {
                    case "kw" -> {
                        if (value.length() > KEYWORD_LIMIT || value.codePoints().anyMatch(Character::isISOControl)) return LIST;
                        kw = value.trim();
                    }
                    case "status" -> {
                        status = filterStatus(value);
                        if (!status.equalsIgnoreCase(value)) return LIST;
                    }
                    case "page" -> {
                        if (!value.matches("[1-9][0-9]{0,9}")) return LIST;
                        page = Integer.parseInt(value);
                    }
                    case "size" -> {
                        if (!value.matches("10|20|50")) return LIST;
                        size = Integer.valueOf(value);
                    }
                    default -> { return LIST; }
                }
            }
            return listPath(kw, status, page, size);
        } catch (IllegalArgumentException e) {
            return LIST;
        }
    }
}

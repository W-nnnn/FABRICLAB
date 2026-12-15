package com.fabriclab.admin.service;

import com.fabriclab.admin.model.AdminModule;
import org.springframework.context.MessageSource;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.text.MessageFormat;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * 控制台内容（FR-A-01、NFR-11）：全部数字来自当次 SQL 的 COUNT，
 * 陈列位与最近上架来自同一份 product 查询。不输出销售额、访客数、转化率等
 * 任何未经真实统计的指标；没有数据时不填示例数字。
 */
@Service
public class ConsoleService {

    public record Featured(String sku, String name, String summary, BigDecimal price,
                           int stock, String status, String statusLabel, String shape,
                           String coverImage) {}
    public record Recent(long id, String sku, String name, String status, String time, boolean live) {}
    public record Need(String label, String title, String detail, String href, boolean accent) {}
    public record WorkItem(String reference, String title, String detail, String href,
                           String image, String datetime, String timeLabel) {}
    public record Workboard(List<WorkItem> shipping, List<WorkItem> enquiries, List<WorkItem> stock) {}
    public record Dashboard(Featured featured, long live, long draft, long low, long ship, long support,
                            List<Need> needs, List<Recent> recent, String today) {}

    private static final DateTimeFormatter ZH_DATE = DateTimeFormatter.ofPattern("yyyy.MM.dd");
    private static final String[] MONTHS = {"Jan","Feb","Mar","Apr","May","Jun",
            "Jul","Aug","Sep","Oct","Nov","Dec"};

    private final ObjectProvider<JdbcTemplate> jdbcProvider;
    private final MessageSource messages;

    public ConsoleService(ObjectProvider<JdbcTemplate> jdbcProvider, MessageSource messages) {
        this.jdbcProvider = jdbcProvider;
        this.messages = messages;
    }

    /**
     * 切片测试（@WebMvcTest）不装配数据源，此时返回全零的空看板而不伪造统计；
     * 真实运行与集成测试中 JdbcTemplate 存在，全部数字来自当次 SQL。
     */
    private JdbcTemplate jdbc() {
        return jdbcProvider.getIfAvailable();
    }

    /** 只列出当前版本真正能进入的模块；未交付入口仍呈现范围，但不给链接、不给数字。 */
    public List<AdminModule> modules() {
        return List.of(
                new AdminModule(m("admin.console.module.catalog"), "/admin/products",
                        m("admin.console.module.catalog.scope"), "FR-A-02、FR-A-03", true),
                new AdminModule(m("admin.console.module.stock"), "/admin/albums",
                        m("admin.console.module.stock.scope"), "FR-A-04、FR-A-07", true),
                new AdminModule(m("admin.console.module.accounts"), "/admin/users",
                        m("admin.console.module.accounts.scope"), "FR-A-07", true),
                new AdminModule(m("admin.console.module.orders"), "/admin/orders",
                        m("admin.console.module.orders.scope"), "FR-A-05、FR-A-06", true),
                new AdminModule(m("admin.console.module.service"), "/admin/service",
                        m("admin.console.module.service.scope"), "扩展 · 售前咨询", true));
    }

    public Dashboard dashboard() {
        if (jdbc() == null) {
            return new Dashboard(null, 0, 0, 0, 0, 0, List.of(), List.of(), today());
        }
        long live = count("SELECT COUNT(*) FROM product WHERE status='ON_SALE'");
        long draft = count("SELECT COUNT(*) FROM product WHERE status='DRAFT'");
        long low = count("SELECT COUNT(*) FROM product WHERE status='ON_SALE' AND stock BETWEEN 1 AND 3");
        long ship = count("SELECT COUNT(*) FROM sales_order WHERE status='PAID'");
        // 扩展表尚未初始化时待回复为 0，不让整个控制台因缺表而不可用
        long support = supportCount();

        Featured featured = jdbc().query(
                "SELECT sku, name, summary, price, stock, status, cover_image FROM product " +
                        "WHERE status='ON_SALE' ORDER BY updated_at DESC, id DESC LIMIT 1",
                rs -> rs.next() ? new Featured(rs.getString("sku"), rs.getString("name"),
                        rs.getString("summary"), rs.getBigDecimal("price"),
                        rs.getInt("stock"), rs.getString("status"),
                        m("admin.prod.hero.live"), shape(rs.getString("name")),
                        rs.getString("cover_image")) : null);

        List<Recent> recent = jdbc().query(
                "SELECT id, sku, name, status, updated_at FROM product ORDER BY updated_at DESC, id DESC LIMIT 3",
                (rs, i) -> {
                    Timestamp ts = rs.getTimestamp("updated_at");
                    LocalDateTime at = ts == null ? LocalDateTime.now() : ts.toLocalDateTime();
                    return new Recent(rs.getLong("id"), rs.getString("sku"), rs.getString("name"),
                            switch (rs.getString("status")) {
                                case "ON_SALE" -> m("admin.prod.statusLive");
                                case "OFF_SALE" -> m("admin.ok.prod.unpublished");
                                default -> m("admin.prod.statusDraft");
                            },
                            relative(at), "ON_SALE".equals(rs.getString("status")));
                });

        List<Need> needs = new ArrayList<>();
        if (support > 0) {
            needs.add(new Need(m("admin.console.label.support"),
                    fmt("admin.console.need.support.title", support),
                    m("admin.console.need.support.detail"), "/admin/service?status=open", true));
        }
        if (ship > 0) {
            needs.add(new Need(m("admin.console.label.ship"),
                    fmt("admin.console.need.ship.title", ship),
                    m("admin.console.need.ship.detail"), "/admin/orders?status=PAID", true));
        }
        if (low > 0) {
            needs.add(new Need(m("admin.console.label.low"),
                    fmt("admin.console.need.low.title", low),
                    m("admin.console.need.low.detail"), "/admin/products?filter=low", true));
        }
        if (draft > 0) {
            needs.add(new Need(m("admin.console.label.draft"),
                    fmt("admin.console.need.draft.title", draft),
                    m("admin.console.need.draft.detail"), "/admin/products?filter=DRAFT", false));
        }

        return new Dashboard(featured, live, draft, low, ship, support, needs, recent, today());
    }

    /** 每个队列只预览最先需要处理的记录，完整队列保留在各自模块。 */
    public Workboard workboard() {
        JdbcTemplate db = jdbc();
        if (db == null) return new Workboard(List.of(), List.of(), List.of());
        List<WorkItem> shipping = db.query("""
                SELECT order_no, receiver_name, total_amount, paid_at FROM sales_order
                WHERE status = 'PAID' ORDER BY paid_at ASC, id ASC LIMIT 5
                """, (rs, i) -> {
            String no = rs.getString("order_no");
            Timestamp paid = rs.getTimestamp("paid_at");
            return workItem(no, rs.getString("receiver_name"), "¥" + rs.getBigDecimal("total_amount").toPlainString(),
                    "/admin/orders/" + segment(no) + "?returnTo=/admin/console", null, paid);
        });
        List<WorkItem> stock = db.query("""
                SELECT id, sku, name, stock, cover_image FROM product
                WHERE status = 'ON_SALE' AND stock BETWEEN 1 AND 3
                ORDER BY stock ASC, updated_at ASC, id ASC LIMIT 5
                """, (rs, i) -> workItem(rs.getString("sku"), rs.getString("name"),
                fmt("admin.desk.stockUnits", rs.getInt("stock")),
                "/admin/products/" + rs.getLong("id") + "/edit", rs.getString("cover_image"), null));
        List<WorkItem> enquiries;
        try {
            enquiries = db.query("""
                    SELECT id, thread_no, subject, last_activity_at FROM service_thread
                    WHERE status = 'OPEN' ORDER BY last_activity_at ASC, id ASC LIMIT 5
                    """, (rs, i) -> workItem(rs.getString("thread_no"), rs.getString("subject"),
                    m("admin.top.awaitingReply"), "/admin/service/" + rs.getLong("id") + "?returnTo=/admin/console",
                    null, rs.getTimestamp("last_activity_at")));
        } catch (org.springframework.jdbc.BadSqlGrammarException ex) {
            // 仅在扩展表尚未安装时让客服空态降级，其他 SQL 错误仍上报。
            if (ex.getSQLException() == null || ex.getSQLException().getErrorCode() != 1146) throw ex;
            enquiries = List.of();
        }
        return new Workboard(shipping, enquiries, stock);
    }

    private WorkItem workItem(String reference, String title, String detail, String href, String image, Timestamp ts) {
        LocalDateTime at = ts == null ? null : ts.toLocalDateTime();
        return new WorkItem(reference, title, detail, href, image,
                at == null ? null : at.toString(), at == null ? null : relative(at));
    }

    private static String segment(String value) {
        return org.springframework.web.util.UriUtils.encodePathSegment(value, java.nio.charset.StandardCharsets.UTF_8);
    }

    private String shape(String name) {
        String n = name == null ? "" : name;
        if (n.contains("围巾") || n.contains("帽")) return "scarf";
        if (n.contains("袜")) return "socks";
        if (n.contains("裙")) return "dress";
        if (n.contains("衬衫") || n.contains("罩衫")) return "shirt";
        if (n.contains("Polo") || n.contains("T 恤") || n.contains("背心")) return "polo";
        if (n.contains("夹克") || n.contains("马甲")) return "jacket";
        if (n.contains("外套") || n.contains("大衣") || n.contains("西装")) return "coat";
        return "turtleneck";
    }

    private long count(String sql) {
        Long value = jdbc().queryForObject(sql, Long.class);
        return value == null ? 0L : value;
    }

    /** 咨询扩展表是可选初始化项：未建表时按 0 处理，不阻塞控制台其余真实统计。 */
    private long supportCount() {
        try {
            return count("SELECT COUNT(*) FROM service_thread WHERE status='OPEN'");
        } catch (org.springframework.dao.DataAccessException e) {
            return 0L;
        }
    }

    private String m(String key) {
        return messages.getMessage(key, null, key, LocaleContextHolder.getLocale());
    }

    private String fmt(String key, Object... args) {
        Locale locale = LocaleContextHolder.getLocale();
        String pattern = messages.getMessage(key, null, key, locale);
        return new MessageFormat(pattern, locale).format(args);
    }

    private String relative(LocalDateTime at) {
        long minutes = Math.max(0, Duration.between(at, LocalDateTime.now()).toMinutes());
        if (minutes < 1) return m("admin.console.time.just");
        if (minutes < 60) return fmt("admin.console.time.min", minutes);
        long hours = minutes / 60;
        if (hours < 24) return fmt("admin.console.time.hour", hours);
        return fmt("admin.console.time.day", hours / 24);
    }

    private String today() {
        LocalDate d = LocalDate.now();
        if ("en".equals(LocaleContextHolder.getLocale().getLanguage())) {
            return d.getDayOfMonth() + " " + MONTHS[d.getMonthValue() - 1] + " " + d.getYear();
        }
        return d.format(ZH_DATE);
    }
}

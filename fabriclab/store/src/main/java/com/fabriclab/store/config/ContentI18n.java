package com.fabriclab.store.config;

import org.springframework.context.i18n.LocaleContextHolder;

import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.Properties;
import java.util.regex.Pattern;

/** 供模板使用的展示词典。商品文案与通用翻译分开查找，不改动数据库原文。 */
public class ContentI18n {

    private static final Properties EN = load("/content-en.properties");
    private static final Properties ZH = load("/content-zh.properties");
    private final Map<Pattern, String> rules = new HashMap<>();

    private static Properties load(String resource) {
        Properties props = new Properties();
        try (InputStream in = ContentI18n.class.getResourceAsStream(resource)) {
            if (in != null) {
                props.load(new InputStreamReader(in, StandardCharsets.UTF_8));
            }
        } catch (IOException | IllegalArgumentException ignored) {
            // 词典不可读时回退原文，不使用未加载完整的词条。
            props.clear();
        }
        return props;
    }

    public ContentI18n() {
        // 带可变数字的消息模板
        rules.put(Pattern.compile("^库存不足，仅剩 (\\d+) 件$"), "Only $1 left in stock");
        rules.put(Pattern.compile("^库存不足，当前可购 (\\d+).*$"), "Insufficient stock — up to $1 available");
        rules.put(Pattern.compile("^单款数量最多 (\\d+).*$"), "Maximum quantity per SKU is $1");
        rules.put(Pattern.compile("^数量必须在 (\\d+)[^\\d]*(\\d+).*$"), "Quantity must be between $1 and $2");
        rules.put(Pattern.compile("^用户名最长 (\\d+) 个字符$"), "Username must be at most $1 characters");
        rules.put(Pattern.compile("^密码长度必须为 (\\d+).*$"), "Password must be at least $1 characters");
        rules.put(Pattern.compile("^搜索关键字最长 (\\d+).*$"), "Search keyword must be at most $1 characters");
        rules.put(Pattern.compile("^商品名称超过 (\\d+).*$"), "Product name must be at most $1 characters");
        rules.put(Pattern.compile("^简介超过 (\\d+).*$"), "Summary must be at most $1 characters");
    }

    /** 中文商品词典同时限定两种语言可改写的原句，避免将自定义详情当作人名或系统消息翻译。 */
    public String copy(String text) {
        if (text == null || !ZH.containsKey(text)) {
            return text;
        }
        return switch (LocaleContextHolder.getLocale().getLanguage()) {
            case "zh" -> ZH.getProperty(text);
            case "en" -> EN.getProperty(text, text);
            default -> text;
        };
    }

    /** 模板入口：按当前 locale 翻译数据库中文名。 */
    public String t(String text) {
        if (text == null || text.isBlank()) {
            return text;
        }
        if (!LocaleContextHolder.getLocale().getLanguage().startsWith("en")) {
            return text;
        }
        String hit = EN.getProperty(text);
        if (hit != null) {
            return hit;
        }
        for (Map.Entry<Pattern, String> rule : rules.entrySet()) {
            java.util.regex.Matcher m = rule.getKey().matcher(text);
            if (m.find()) {
                return m.replaceAll(rule.getValue());
            }
        }
        return text;
    }
}

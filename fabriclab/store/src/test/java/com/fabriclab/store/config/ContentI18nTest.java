package com.fabriclab.store.config;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.i18n.LocaleContext;
import org.springframework.context.i18n.LocaleContextHolder;

import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.*;

class ContentI18nTest {
    private final ContentI18n tr = new ContentI18n();
    private final LocaleContext previous = LocaleContextHolder.getLocaleContext();

    @AfterEach
    void restoreLocale() {
        LocaleContextHolder.setLocaleContext(previous);
    }

    @Test
    void onlyExactProductCopyIsRewritten() {
        String summary = "羊毛直筒半裙，垂顺不贴身，及膝长度。";
        LocaleContextHolder.setLocale(Locale.CHINA);
        assertTrue(tr.copy(summary).contains("直落至膝"));
        assertEquals(summary, tr.t(summary));
        assertEquals("羊毛直筒半裙 · 墨黑", tr.t("羊毛直筒半裙 · 墨黑"));

        LocaleContextHolder.setLocale(Locale.UK);
        assertTrue(tr.copy(summary).contains("straight to the knee"));
        assertEquals("Straight Wool Skirt · Ink Black", tr.t("羊毛直筒半裙 · 墨黑"));
        assertEquals("Only 3 left in stock", tr.t("库存不足，仅剩 3 件"));
        assertEquals("Lin Xiao", tr.t("林晓"));

        for (Locale locale : List.of(Locale.CHINA, Locale.UK)) {
            LocaleContextHolder.setLocale(locale);
            assertNull(tr.copy(null));
            for (String text : List.of(" ", summary + "新配色", "工艺：手工包边与暗缝，定制版", "克重：321g/m²",
                    "林晓", "账号或密码错误，或账号不可用", "库存不足，仅剩 3 件", "请问这件还有别的尺寸吗？")) {
                assertEquals(text, tr.copy(text));
            }
        }
    }

    @Test
    void productDictionaryCoversAllColourwaysAndPreservesWeights() throws IOException {
        Properties product = new Properties();
        try (var stream = getClass().getResourceAsStream("/content-zh.properties")) {
            assertNotNull(stream);
            product.load(new InputStreamReader(stream, StandardCharsets.UTF_8));
        }
        var keys = product.stringPropertyNames();
        assertEquals(60, keys.stream().filter(k -> k.contains("。面料：")).count());
        assertEquals(42, keys.stream().filter(k -> k.endsWith("。") && !k.startsWith("本站")).count());
        for (String key : keys) {
            LocaleContextHolder.setLocale(Locale.CHINA);
            String zh = tr.copy(key);
            assertFalse(zh.isBlank(), key);
            assertEquals(product.getProperty(key), zh);
            LocaleContextHolder.setLocale(Locale.ENGLISH);
            String en = tr.copy(key);
            assertFalse(en.isBlank() || en.matches(".*\\p{IsHan}.*"), key);
            if (key.startsWith("克重：")) {
                String weight = key.substring(3).replace("g/m²", " g/m²");
                assertEquals("克重：" + weight, zh);
                assertEquals("Fabric weight: " + weight, en);
            } else if (key.startsWith("版型：")) {
                assertTrue(en.endsWith(tr.copy(key.substring(3))), key);
            } else if (key.contains("。面料：")) {
                String name = key.substring(0, key.indexOf('。'));
                String colour = tr.t(name).split(" · ")[1].toLowerCase(Locale.ROOT);
                assertTrue(en.endsWith(" in " + colour), key);
            }
        }
    }

    @Test
    void demoNoticeAndPackSizeAreNotLost() {
        String notice = "本站为品牌演示站点，商品、价格与库存仅用于展示。每个款号为一个可购买单位，尺码与配色体现在款名中。";
        LocaleContextHolder.setLocale(Locale.CHINA);
        assertTrue(tr.copy(notice).contains("商品、价格与库存仅供展示"));
        assertTrue(tr.copy("规格：中筒 · 三双装").contains("三双装"));
        LocaleContextHolder.setLocale(Locale.ENGLISH);
        assertTrue(tr.copy(notice).contains("Products, prices and stock are for display only"));
        assertTrue(tr.copy("规格：中筒 · 三双装").contains("Three pairs"));
        assertEquals("Details: Reinforced heels and toes", tr.copy("工艺：加固脚跟与袜尖"));
    }
}

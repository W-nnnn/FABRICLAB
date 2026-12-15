package com.fabriclab.store.config;

import com.fabriclab.store.entity.Product;
import com.fabriclab.store.model.FitGuide;
import org.junit.jupiter.api.Test;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

class StoreFitGuideTest {
    private Product product(String name) {
        Product item = new Product();
        item.setName(name);
        return item;
    }

    @Test void genericScarfMeasurementsDoNotAppearOnUnrelatedPieces() {
        for (String name : List.of("羊绒针织帽", "罗纹羊毛袜", "羊毛直筒半裙", "细吊带背心")) {
            assertTrue(FitGuide.of(product(name)).isEmpty(), name);
        }
        assertEquals("fit.lheight", FitGuide.of(product("羊绒围巾")).getFirst().labelKey());
    }

    @Test void hoodedSweatshirtUsesGarmentGuideAndExistingCut() {
        Product item = product("厚磅连帽卫衣");
        item.setDescription("面料：棉\n版型：宽松落肩");
        assertEquals("宽松落肩", FitGuide.fitOf(item));
        assertEquals("fit.length", FitGuide.of(item).getFirst().labelKey());
    }
}

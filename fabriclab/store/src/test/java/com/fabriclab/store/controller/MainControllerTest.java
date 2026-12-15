package com.fabriclab.store.controller;

import com.fabriclab.store.entity.Product;
import com.fabriclab.store.service.BrandService;
import com.fabriclab.store.service.BrowseService;
import com.fabriclab.store.service.BrowseService.HomeView;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import com.fabriclab.store.mapper.StoreUserMapper;
import com.fabriclab.store.security.CsrfService;
import com.fabriclab.store.service.CartService;
import com.fabriclab.store.service.CurrentUserService;

import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.List;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.model;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.view;

/** 首页渲染与健康检查（Mock 服务层，不依赖数据库）。 */
@WebMvcTest(MainController.class)
class MainControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private BrandService brandService;

    @MockitoBean
    private BrowseService browseService;


    @MockitoBean
    private CsrfService csrfService;

    @MockitoBean
    private CurrentUserService currentUserService;

    @MockitoBean
    private CartService cartService;

    @MockitoBean
    private StoreUserMapper storeUserMapper;

    @BeforeEach
    void stubBrandAndHome() {
        lenient().when(csrfService.token(any())).thenReturn("token-x");
        lenient().when(currentUserService.from(any())).thenReturn(null);
        when(brandService.brand()).thenReturn("FABRICLAB");
        when(brandService.tagline()).thenReturn("未染");

        Product product = new Product();
        product.setId(7L);
        product.setName("亚麻通勤衬衫");
        product.setPrice(new BigDecimal("199.00"));
        product.setStock(10);
        when(browseService.homeView())
                .thenReturn(new HomeView(List.of(), List.of(product), List.of(product)));
    }

    @Test
    void mainPageRendersBrandAndHomeSections() throws Exception {
        mockMvc.perform(get("/main"))
                .andExpect(status().isOk())
                .andExpect(view().name("index"))
                .andExpect(model().attribute("brand", "FABRICLAB"))
                .andExpect(content().string(containsString("未染")))
                .andExpect(content().string(containsString("新品上架")))
                .andExpect(content().string(containsString("精选推荐")))
                .andExpect(content().string(containsString("亚麻通勤衬衫")))
                .andExpect(content().string(containsString("¥ 199.00")));
    }

    @Test
    void indexAndRootShareTheSameView() throws Exception {
        mockMvc.perform(get("/")).andExpect(status().isOk()).andExpect(view().name("index"));
        mockMvc.perform(get("/index")).andExpect(status().isOk()).andExpect(view().name("index"));
    }

    @Test
    void lookbookHasItsOwnUrlAndConnectsStoriesToShopping() throws Exception {
        var line = new com.fabriclab.store.entity.Category();
        line.setId(1L);
        line.setName("通勤出行");
        when(browseService.categoryTree()).thenReturn(List.of(new BrowseService.CategoryBranch(line, List.of())));
        mockMvc.perform(get("/lookbook"))
                .andExpect(status().isOk())
                .andExpect(view().name("lookbook"))
                .andExpect(content().string(containsString("id=\"look-1\"")))
                .andExpect(content().string(containsString("href=\"/series/1\"")))
                .andExpect(content().string(containsString("href=\"/category?category=1\"")));
        mockMvc.perform(get("/main"))
                .andExpect(content().string(containsString("class=\"cover-lookbook\" href=\"/lookbook\"")));
    }

    @Test
    void healthReportsCurrentStage() throws Exception {
        mockMvc.perform(get("/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.stage").value("T5"));
    }
}

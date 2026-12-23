package com.fabriclab.store.config;

import com.fabriclab.store.security.AuthInterceptor;
import com.fabriclab.store.security.CsrfInterceptor;
import com.fabriclab.store.security.CsrfService;
import com.fabriclab.store.mapper.StoreUserMapper;
import com.fabriclab.store.service.CurrentUserService;
import org.apache.catalina.connector.Connector;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.web.embedded.tomcat.TomcatServletWebServerFactory;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.time.Duration;

/**
 * MVC 拦截器装配：全部 POST 校验 CSRF 令牌；受保护入口做身份、
 * 角色与启用状态检查（数据归属在业务入口用 CurrentUserService.requireOwner 校验）。
 * 受保护路径为购物车 / 结算 / 订单 / 支付 / 账户前缀，对应模块在后续任务落地。
 */
@Configuration
public class WebMvcConfig implements WebMvcConfigurer {

    private final CsrfService csrfService;
    private final StoreUserMapper storeUserMapper;
    private final CurrentUserService currentUserService;

    public WebMvcConfig(CsrfService csrfService, StoreUserMapper storeUserMapper,
                        CurrentUserService currentUserService) {
        this.csrfService = csrfService;
        this.storeUserMapper = storeUserMapper;
        this.currentUserService = currentUserService;
    }

    /** 本地双栈预览：主监听为 ::1 时保留旧 IPv4 地址，不监听外部网卡。 */
    @Bean
    @ConditionalOnProperty(name = "store.preview.dual-loopback", havingValue = "true")
    WebServerFactoryCustomizer<TomcatServletWebServerFactory> previewIpv4Loopback(
            @Value("${server.port}") int port, @Value("${server.address:}") String address) {
        if (!"::1".equals(address)) throw new IllegalStateException("双栈预览的主地址应为 ::1");
        return factory -> {
            Connector ipv4 = new Connector(TomcatServletWebServerFactory.DEFAULT_PROTOCOL);
            ipv4.setPort(port);
            ipv4.setProperty("address", "127.0.0.1");
            factory.addAdditionalTomcatConnectors(ipv4);
        };
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        // 自托管字体跨页面复用，HTML（包括账户和订单）仍然禁止存储。
        registry.addResourceHandler("/fonts/**")
                .addResourceLocations("classpath:/static/fonts/")
                .setCacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePublic());
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new CsrfInterceptor(csrfService));
        registry.addInterceptor(new PageNoCacheInterceptor())
                // 仅页面禁存；静态资源使用各自的缓存策略。
                .excludePathPatterns("/css/**", "/js/**", "/images/**", "/fonts/**", "/webjars/**", "/favicon.ico");
        registry.addInterceptor(new AuthInterceptor(storeUserMapper, currentUserService))
                // 客服中心 /service 匿名可看常见问题；我的咨询与全部写操作必须登录
                .addPathPatterns("/cart/**", "/checkout/**", "/orders/**", "/payment/**", "/account/**",
                        "/service/threads", "/service/threads/**");
    }
}

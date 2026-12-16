# fabriclab-admin

FABRICLAB 后台管理端，端口 8081，与用户端（`fabriclab/store`，8080）独立部署、共享同一 `FABRICLAB` 库（MySQL 8.4@3306）。当前阶段：商品、相册、顾客账号、订单与客服工作台已全部交付。

设计依据：`docs/admin-design.md`（角色、用例、模块、字段与状态、权限矩阵）；视觉规范见 `docs/admin-ui-design.md`、`docs/admin-ui-design.en.md` 与 `docs/admin-ui-prototype.html`。

## 结构

```
src/main/java/com/fabriclab/admin/
├── config/       分页、语言（中 / 英）、商品内容词典、拦截器装配
├── controller/   登录、控制台、分类、款号、相册、顾客账号、订单、客服、搜索、错误页
├── service/      登录会话、分类树、商品维护、增量补货、相册、账号维护、控制台计数、订单、客服工单、描述编解码
├── model/        表单白名单与列表 / 相册 / 账号视图
├── entity/       与用户端同库同表的实体
├── mapper/       对应 Mapper
├── security/     CSRF 与 /admin/** 访问检查
└── exception/    业务 400 / 未找到 404 / CSRF 403
src/main/resources/
├── application.yml             8081、会话 Cookie ADMINSESSION、数据源
├── templates/                  signon / console / categories / category-form / products / product-form / album / albums / users / user-detail / orders / order-detail / support / support-detail / error / fragments
├── messages.properties         界面文案（messages_en.properties 为英文版）
├── content-en.properties       商品数据英译词典
├── static/css/                  admin.css 基础与侧栏；office.css 控制台；catalog-ops.css 商品与相册；member-ops.css 会员；care-ops.css 订单与客服
└── static/images/products/     相册预览缩略图（320px，与用户端同名路径）
```

## 数据层约定

- 与用户端共享同一 `FABRICLAB` 库与同一份 DDL（仓库根目录 `01-schema.sql`，导入时库名替换为 `FABRICLAB`），后台不建表、不清库、不加字段；客服扩展表 `service_thread` / `service_message` 同库共享。
- 默认数据源为真实库 `FABRICLAB@3306`、账号 `fabriclab/fabriclab`（写入 `application.yml` 默认值，启动零环境变量）；覆盖时用 `MYSQL_HOST`、`MYSQL_PORT`、`MYSQL_DATABASE`、`MYSQL_USER`、`MYSQL_PASSWORD` 环境变量，口令不入仓库。
- 相册的图类型与来源许可不新增字段，编进 `product_image.alt_text`（格式 `F|来源|替代文本`，`F` 平铺 / `W` 上身 / `D` 细节）。
- 后台账号管理只作用于 `role='CUSTOMER'` 的账号；管理员账号本身不被后台功能修改。

## 构建与验证

```bash
mvn test
mvn spring-boot:run --server.port=8081
```

宿主环境若注入 `SERVER__PORT`，会覆盖配置文件端口；显式指定 `--server.port=8081` 可保证落在 8081。

真库验收需先准备数据（空库执行 `01-schema.sql`，再执行用户端 `store/src/main/resources/db/seed-data.sql`）：

```bash
export MYSQL_USER=fabriclab
export MYSQL_PASSWORD=fabriclab
mvn test
```

| 地址 | 结果 |
|---|---|
| `http://localhost:8081/` | 跳转控制台；未登录再跳登录页 |
| `http://localhost:8081/admin/signon` | 后台登录：仅启用的 ADMIN、统一失败提示、账号回显口令不回显 |
| `http://localhost:8081/admin/console` | 控制台：登录身份与会话规则；待发货、待回复、低库存与草稿款的具体记录直达处理页；不显示未统计的经营指标 |
| `http://localhost:8081/admin/categories` | 两级分类：新增、编辑、删除（有子分类或商品引用时拒绝） |
| `http://localhost:8081/admin/products` | 款号列表：实物陈列与工作清单切换、筛选、搜索、分页、批量上下架、行菜单（相册 / 补货 / 上下架 / 删除），切换偏好按会话保留 |
| `http://localhost:8081/admin/products/new`、`/{id}/edit` | 新增与编辑；编辑页按档案、封面、面料文案、销售资料、核对保存分区，库存只读，补货走独立入口 |
| `http://localhost:8081/admin/albums` | 服装相册列表：按款号列出真实相册张数，逐款进入相册维护 |
| `http://localhost:8081/admin/albums/{id}` | 服装相册维护：平铺 / 上身 / 细节三组、来源与许可、设为封面、空组入口 |
| `http://localhost:8081/admin/products/{id}/album` | 款号维护保留的相册跳转页，同一详情页、归属款号模块 |
| `http://localhost:8081/admin/users` | 顾客账号列表：用户名包含匹配、状态分段、ID 升序分页、订单数与累计 |
| `http://localhost:8081/admin/users/{id}` | 账号资料：只读身份、联系方式、最近订单与全部订单入口；资料编辑、重置口令与启停各自独立提交 |
| `http://localhost:8081/admin/orders` | 订单列表：订单号完整精确搜索或按顾客编号筛选、五状态分段、分页缺省 10、待发货队列快捷发货；查询条件在详情与操作后保留 |
| `http://localhost:8081/admin/orders/{orderNo}` | 订单详情：明细快照、流转记录、收货与支付信息；改收货、发货、受限删除 |
| `http://localhost:8081/admin/service` | 客服工作台：待回复与已处理分组、状态与关键字筛选，进入详情 |
| `http://localhost:8081/admin/service/{id}` | 咨询详情：待回复队列可切换，完整对话，回复并可继续下一条、关闭（OPEN/REPLIED）、重开（CLOSED→OPEN）；回复失败保留草稿 |
| `POST http://localhost:8081/admin/products/{id}/restock` | 增量补货：正整数，按最新库存加算并递增 `version` |
| `http://localhost:8081/health` | `{"status":"UP","app":"fabriclab-admin","stage":"T16"}` |

## 库存与相册口径

- 补货为增量语义：只收 1—9999 的正整数，服务端重查最新 `stock` 与 `version` 后条件更新；期间被下单、取消或另一次补货改写时整条更新落空并提示重试，不覆盖别人的写入。
- 商品保存不接收库存，编辑页库存只读；新建时可填初始库存。
- 相册按 `sort_order`、`id` 升序出图；设为封面写 `product.cover_image` 并推 `version`；相册为空时用户端回退封面，封面为空再用缺省图。
- 用户端读 `alt_text` 时用同名规则只取替代文本，历史数据（无前缀）原样保留，不把编码写进 `alt`。
- 相册页图片为同名 320px 缩略图，仅用于后台预览；用户端仍使用原图。

## 访问与会话口径

- 后台路径统一 `/admin` 前缀；`/admin/**` 全部入口先过访问检查，登录页 `/admin/signon` 例外。
- 检查内容为「会话有身份 + 库中 `role=ADMIN` + `status=ENABLED`」；三者缺一即跳登录页，已在登录态的被停用、被改角色、被删除账号同时失效会话。
- 会话 Cookie 独立命名 `ADMINSESSION`（`HttpOnly`），端口 8081、会话属性键 `admin*` 前缀；携带用户端 `STORESESSION` 访问后台不产生任何权限。
- 登录成功更换会话标识（会话固定防护），会话只存最小身份与登录时间；口令 BCrypt 存储、不回显、不记日志。
- 退出为 POST + CSRF 状态变更，使后台会话失效，返回登录页；不影响用户端会话与数据库购物车。
- 全部 POST 校验会话级表单令牌，缺失或篡改返回 403「无效表单防护请求」。

## 控制台口径

- 不展示订单量、销售额、转化率、访客数等任何后台未真实统计的指标。
- 首屏为真实待办：待发货订单、待回复咨询、低库存与草稿款，各自按等待时间或库存排序，最多显示五条，点击直达可处理的记录。
- 另有当前管理员身份（账号、显示名、角色、本次登录时间）、会话与访问规则、商品资料与模块入口。
- 所有数字来自当次 SQL；扩展表未初始化时相关队列按空处理，不阻塞其余页面。

## 账号管理口径

- 只返回 `role='CUSTOMER'` 的账号；管理员账号不出现在列表，也不能通过详情、重置、启停读写，访问即 404。
- 可改显示名、邮箱、电话；用户名与角色创建后不可改，提交不同值直接拒绝。
- 重置口令写统一初始口令 `Passw0rd!2026`（每次新盐），不接收新口令输入；旧口令立即失效。
- 用户端会话里存着口令散列指纹，重置后下一次受保护请求即失效；改资料不动散列，不会踢掉在线会话。
- 启停带原状态条件更新，重复操作不写库并提示当前状态；停用只影响登录与在线会话，历史订单与快照不变。

## 订单管理口径

- 查单走订单号完整精确匹配或会员 ID 筛选，订单号超 40 字符 400；五状态分段计数实时，非法状态值 400；页大小缺省 10。
- 从列表进入详情、发货、改收货或删除后保留原查询与分页条件；删除落在最后一页时回退到有效页。
- 详情全部读成交快照：金额、明细、支付方式与凭证只读；流转记录展示下单 / 支付 / 发货 / 完成 / 取消，未发生节点空心。
- 修改收货信息限待支付、待发货；收货人 / 电话 / 地址必填且限长，更新带状态条件，防并发改单。
- 发货仅 `PAID → SHIPPED` 条件更新并写首次 `shipped_at`；重复发货不改首次时间，非法状态发货被拒并提示当前状态（AC-29）。
- 删除仅限已取消且无支付凭证的教学演示订单，同一事务先明细后主表；有效交易订单删除一律被拒。

## 客服工作台口径

- 售前选购咨询处理，不含退款 / 退换 / 售后工单 / 物流轨迹（需求规约 3.3 排除项）；不显示任何未经真实统计的回复量指标。
- 详情页侧栏列出同一队列的待回复咨询，回复后可继续处理下一条；来源队列、状态与关键词在迁移中保留。
- 状态机 OPEN→REPLIED→CLOSED，CLOSED 可重开回 OPEN；回复与关闭对非 CLOSED 状态开放，非法迁移被条件更新拒绝并提示当前状态。
- 与用户端 `/service` 同库同表（`service_thread` / `service_message`）；模块设计见 `docs/service-design.md`。

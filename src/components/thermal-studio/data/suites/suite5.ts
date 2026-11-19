import { TemplateSuite } from '../../types/receipt';

/**
 * 左岸咖啡馆·报章诗意（Stitch 样张 7_3 保真版，2026-09-30 WYSIWYG 重写）
 * ---------------------------------------------------------------------------
 * 全部 7 联的节点数据 = 7_3 样张逐字逐版式编码（fidelity: true）：
 *   - 编译器在 fidelity 模式下不注入通用票头/票尾，数据即全部版面；
 *   - 版式语义：meta.lines(l/r 两栏 + dots 点线引导 + note 小字) / boxTop/boxBottom
 *     (盒内上下小字) / align+scale (大字号对齐) / wrapStyle (盒装/虚线) / QR2D+lines (左文右码)。
 * 文本事实源：C:\Users\Public\WBShared\stitch_minimalist_editor_design_tokens\export\7_3\rcpt-0X.clean.html
 */
export const suite5: TemplateSuite = {
  id: 'suite-5',
  screenId: 'd6db0290ca8d4151b72e5052fe0c1692',
  title: '左岸咖啡馆·报章诗意',
  subtitle: '报纸排版报头 / 文学箴言 / 打字机等宽字体 / 漫游指南',
  category: '复古咖啡',
  tag: '报章',
  badge: '复古排版',
  fontType: 'mono',
  primaryWrap: 'standard_border',
  align: 'left',
  lineSpacing: 4,
  fontSizePt: 9.0,
  tableScale: '1x',
  invertTable: false,
  copies: [
    // ═══ 1. LA GAZETTE 堂食报章账单 ═══
    {
      id: 's5-c1',
      suiteId: 'suite-5',
      screenId: 'd6db0290ca8d4151b72e5052fe0c1692',
      number: 1,
      title: '1. 堂食报章账单 (La Gazette)',
      subtitle: '报头 masthead / 诗意点线菜单 / 作家签名栏',
      tag: '早报',
      status: 'ready',
      fidelity: true,
      containers: [
        {
          id: 'c-head-5', type: 'CONT-HEAD', name: '报头容器', title: 'LE JOURNAL DU CAFÉ 报头',
          tag: 'HEAD', icon: 'newspaper', desc: '刊号小字 / 大字报头 / 副题 / 版本行',
          hardwareOpcodes: ['ESC a 01'], startDotRow: 16, heightDots: 96,
          nodeIds: ['n-501', 'n-502', 'n-503', 'n-504'],
        },
        {
          id: 'c-meta-5', type: 'CONT-META', name: '台面账头容器', title: '两栏台面账头 + 文学箴言',
          tag: 'META', icon: 'menu_book', desc: '左账单信息 / 右桌号大字 / 引用句',
          hardwareOpcodes: ['ESC a 00'], startDotRow: 112, heightDots: 150, dividerStyle: 'solid_1px',
          nodeIds: ['n-505', 'n-506', 'n-507'],
        },
        {
          id: 'c-body-5', type: 'CONT-BODY', name: '明细容器', title: '诗意点线菜单',
          tag: 'BODY', icon: 'coffee', desc: '品名+点线+数量价格 / 法文短语注释',
          hardwareOpcodes: ['ESC 3 24', 'ESC a 00'], startDotRow: 262, heightDots: 210, dividerStyle: 'solid_1px',
          nodeIds: ['n-508'],
        },
        {
          id: 'c-calc-5', type: 'CONT-CALC', name: '精算容器', title: '合计 + 净额大字盒',
          tag: 'CALC', icon: 'calculate', desc: '右对齐三行合计 / § NET À RÉGLER § 盒',
          hardwareOpcodes: ['ESC a 02'], startDotRow: 472, heightDots: 140, dividerStyle: 'dashed_2x',
          nodeIds: ['n-509', 'n-510'],
        },
        {
          id: 'c-perk-5', type: 'CONT-PERK', name: '文学尾注容器', title: '结语引用 + 签名行',
          tag: 'PERK', icon: 'history_edu', desc: 'Journal de Bord 引用 / 作者签名',
          hardwareOpcodes: ['ESC a 01'], startDotRow: 612, heightDots: 90,
          nodeIds: ['n-511', 'n-512'],
        },
        {
          id: 'c-foot-5', type: 'CONT-FOOT', name: '数字副刊容器', title: '左文右码数字副刊',
          tag: 'FOOT', icon: 'qr_code_2', desc: 'LA REVUE NUMÉRIQUE / WIFI / 右侧二维码',
          hardwareOpcodes: ['GS k 02', 'ESC a 01', 'GS V 41'], startDotRow: 702, heightDots: 110, dividerStyle: 'solid_1px',
          nodeIds: ['n-513'],
        },
      ],
      nodes: [
        {
          id: 'n-501', containerId: 'c-head-5', name: 'gazette_kicker', type: 'TXT', path: 'root > gazette_kicker',
          text: 'CHRONIQUE DE SAINT-GERMAIN-DES-PRÉS', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false, fontSizePt: 7.5,
        },
        {
          id: 'n-502', containerId: 'c-head-5', name: 'gazette_masthead', type: 'TXT', path: 'root > gazette_masthead',
          text: 'LE JOURNAL DU CAFÉ', wrapStyle: 'none', align: 'center', scale: '4x',
          doubleStrike: true, invertPrint: false, fontSizePt: 15,
        },
        {
          id: 'n-503', containerId: 'c-head-5', name: 'gazette_tagline', type: 'TXT', path: 'root > gazette_tagline',
          text: "L'ESPRIT DE LA RIVE GAUCHE", wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false,
        },
        {
          id: 'n-504', containerId: 'c-head-5', name: 'gazette_edition_row', type: 'TXT', path: 'root > gazette_edition_row',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
          meta: { lines: [{ l: 'NO. 8821 · ÉDITION DU SOIR', r: 'PRIX: AU COMPTOIR' }] },
        },
        {
          id: 'n-505', containerId: 'c-meta-5', name: 'bill_header_kv', type: 'TXT', path: 'root > bill_header_kv',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
          meta: {
            lines: [
              { l: 'BILLET DE TABLE · SALLE LITTÉRAIRE', r: 'PLACE ASSISE' },
              { l: "L'ADDITION POÉTIQUE / 账单", bold: true },
              { l: 'Tirage: #RG-2026-904 • 19:42:08' },
            ],
          },
        },
        {
          id: 'n-506', containerId: 'c-meta-5', name: 'table_number_big', type: 'TXT', path: 'root > table_number_big',
          text: 'Table 04', wrapStyle: 'none', align: 'right', scale: '4x',
          doubleStrike: true, invertPrint: false, fontSizePt: 14,
          meta: { subtext: '2 Couverts • Hôte: Simone' },
        },
        {
          id: 'n-507', containerId: 'c-meta-5', name: 'literary_quote', type: 'TXT', path: 'root > literary_quote',
          text: '"Lire, c\'est boire et manger l\'esprit."\nBoulevard Saint-Germain, Paris VI', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false,
        },
        {
          id: 'n-508', containerId: 'c-body-5', name: 'poetic_menu', type: 'TXT', path: 'root > poetic_menu',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
          meta: {
            lines: [
              { l: "Café Crème au Lait d'Avoine", r: 'x2   68.00', dots: true, note: '"L\'arôme subtil du café torréfié, velouté de mousse crémeuse."' },
              { l: 'Croissant Doré au Beurre Charentes', r: 'x2   36.00', dots: true, note: '"Feuilletage croustillant façonné à l\'aube des poètes."' },
              { l: 'Tartine Rive Gauche Chèvre & Miel', r: 'x1   58.00', dots: true, note: '"Pain au levain rustique, miel de châtaignier et thym frais."' },
              { l: 'Thé Noir Fumé des Philosophes', r: 'x1   42.00', dots: true, note: '"Infusion sombre et contemplative, notes d\'écorce de chêne."' },
            ],
          },
        },
        {
          id: 'n-509', containerId: 'c-calc-5', name: 'gazette_totals', type: 'TXT', path: 'root > gazette_totals',
          text: '', wrapStyle: 'none', align: 'right', scale: '1x', doubleStrike: false, invertPrint: false,
          meta: {
            lines: [
              { l: 'Sous-Total Brut (6 Articles):', r: '¥ 204.00' },
              { l: 'Privilège des Écrivains du Dimanche (-15%):', r: '-¥ 30.60' },
              { l: 'TVA & Service Littéraire Inclus:', r: '¥ 15.76' },
            ],
          },
        },
        {
          id: 'n-510', containerId: 'c-calc-5', name: 'net_a_regler_box', type: 'TXT', path: 'root > net_a_regler_box',
          text: '¥ 173.40', wrapStyle: 'standard_border', align: 'center', scale: '3x',
          doubleStrike: true, invertPrint: false, fontSizePt: 14,
          meta: { boxTop: '§ NET À RÉGLER AU COMPTOIR §', boxBottom: 'Acquitté via WeChat Pay • Réf: #LIT-88402' },
        },
        {
          id: 'n-511', containerId: 'c-perk-5', name: 'closing_quote', type: 'TXT', path: 'root > closing_quote',
          text: '"Les heures passées dans un café ne se déduisent point de la vie, elles en forment la marge lumineuse."\n— Journal de Bord · Saint-Germain', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false,
        },
        {
          id: 'n-512', containerId: 'c-perk-5', name: 'author_signature_row', type: 'TXT', path: 'root > author_signature_row',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
          meta: { lines: [{ l: "Signature de l'Auteur: ______", r: 'Imprimé 80mm' }] },
        },
        {
          id: 'n-513', containerId: 'c-foot-5', name: 'revue_qr_block', type: 'QR2D', path: 'root > revue_qr_block',
          text: 'RIVE-GAUCHE-REVUE-2026', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false, qrSize: 5,
          meta: { lines: [{ l: 'LA REVUE NUMÉRIQUE\n扫码阅览本周左岸咖啡副刊\nWIFI: RIVE-GAUCHE-POETES' }] },
        },
      ],
    },

    // ═══ 2. BULLETIN EXPRESS 自提快报 ═══
    {
      id: 's5-c2',
      suiteId: 'suite-5',
      screenId: 'd6db0290ca8d4151b72e5052fe0c1692',
      number: 2,
      title: '2. 自提快报 (Bulletin Express)',
      subtitle: '取餐大号 N° / 保温柜柜号 / 开柜码',
      tag: '自提',
      status: 'ready',
      fidelity: true,
      containers: [
        {
          id: 'c2-head-5', type: 'CONT-HEAD', name: '快报报头', title: 'BULLETIN EXPRESS 报头',
          tag: 'HEAD', icon: 'campaign', desc: '快讯小字 / 大字报名 / 副题',
          hardwareOpcodes: ['ESC a 01'], startDotRow: 16, heightDots: 80,
          nodeIds: ['n-52a', 'n-52b', 'n-52c'],
        },
        {
          id: 'c2-call-5', type: 'CONT-META', name: '叫号大码盒', title: '§ CODE D\'APPEL § 取餐大码',
          tag: 'META', icon: 'pin', desc: 'N° 309 大字盒 + 保温柜位',
          hardwareOpcodes: ['ESC a 01', 'ESC E 01'], startDotRow: 96, heightDots: 120, dividerStyle: 'solid_1px',
          nodeIds: ['n-52d'],
        },
        {
          id: 'c2-meta-5', type: 'CONT-BODY', name: '取餐信息', title: '预约时间 / 收件人 / 渠道',
          tag: 'BODY', icon: 'schedule', desc: '三行两栏信息 + 饮品甜点清单',
          hardwareOpcodes: ['ESC a 00'], startDotRow: 216, heightDots: 170,
          nodeIds: ['n-52e', 'n-52f', 'n-52g'],
        },
        {
          id: 'c2-code-5', type: 'CONT-CALC', name: '开柜码容器', title: '开柜密码 + 巨型码阵',
          tag: 'CALC', icon: 'password', desc: '开柜口令行 + 装饰码块',
          hardwareOpcodes: ['GS ( k'], startDotRow: 386, heightDots: 260, dividerStyle: 'dashed_2x',
          nodeIds: ['n-52h', 'n-52i', 'n-52j'],
        },
        {
          id: 'c2-foot-5', type: 'CONT-FOOT', name: '诗意尾注', title: '引语落款',
          tag: 'FOOT', icon: 'format_quote', desc: '一句左岸祝语',
          hardwareOpcodes: ['ESC a 01', 'GS V 41'], startDotRow: 646, heightDots: 60,
          nodeIds: ['n-52k'],
        },
      ],
      nodes: [
        {
          id: 'n-52a', containerId: 'c2-head-5', name: 'bulletin_kicker', type: 'TXT', path: 'root > bulletin_kicker',
          text: 'DÉPÊCHE RAPIDE DU COMPTOIR', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false, fontSizePt: 7.5,
        },
        {
          id: 'n-52b', containerId: 'c2-head-5', name: 'bulletin_masthead', type: 'TXT', path: 'root > bulletin_masthead',
          text: 'BULLETIN EXPRESS', wrapStyle: 'none', align: 'center', scale: '3x',
          doubleStrike: true, invertPrint: false, fontSizePt: 14,
        },
        {
          id: 'n-52c', containerId: 'c2-head-5', name: 'bulletin_tagline', type: 'TXT', path: 'root > bulletin_tagline',
          text: '左岸随行小憩 · 即刻自提凭单', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false,
        },
        {
          id: 'n-52d', containerId: 'c2-call-5', name: 'call_number_box', type: 'TXT', path: 'root > call_number_box',
          text: 'N° 309', wrapStyle: 'standard_border', align: 'center', scale: '4x',
          doubleStrike: true, invertPrint: false, fontSizePt: 16,
          meta: { boxTop: "§ CODE D'APPEL COMPTOIR §", boxBottom: 'CASIER THERMIQUE : GUICHET [ G - 02 ]' },
        },
        {
          id: 'n-52e', containerId: 'c2-meta-5', name: 'pickup_info_kv', type: 'TXT', path: 'root > pickup_info_kv',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
          meta: {
            lines: [
              { l: 'Heure Prévue:', r: '19:55 PRÊT À EMPORTER', bold: true },
              { l: 'Destinataire:', r: 'Mme. Delacroix (137****6108)' },
              { l: 'Canal:', r: 'Mini-Gazette Numérique' },
            ],
          },
        },
        {
          id: 'n-52f', containerId: 'c2-meta-5', name: 'pickup_items', type: 'TXT', path: 'root > pickup_items',
          text: 'Sommaire des Boissons & Douceurs:', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
          meta: {
            lines: [
              { l: '[✓] Café Filtre Origine Éthiopie x1', r: 'Chaud', note: '└ Gobelet en fibre kraft écologique' },
              { l: '[✓] Financier aux Amandes Douces x2', r: 'En sachet' },
            ],
          },
        },
        {
          id: 'n-52g', containerId: 'c2-meta-5', name: 'pickup_spare', type: 'TXT', path: 'root > pickup_spare',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
        },
        {
          id: 'n-52h', containerId: 'c2-code-5', name: 'locker_code_label', type: 'TXT', path: 'root > locker_code_label',
          text: "CODE D'OUVERTURE RAPIDE DU CASIER", wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: true, invertPrint: false,
        },
        {
          id: 'n-52i', containerId: 'c2-code-5', name: 'locker_code_caption', type: 'TXT', path: 'root > locker_code_caption',
          text: '* 3 0 9 - G 0 2 - G A Z E T T E *', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false, fontSizePt: 8,
        },
        {
          id: 'n-52j', containerId: 'c2-code-5', name: 'locker_code_qr', type: 'QR2D', path: 'root > locker_code_qr',
          text: '309-G02-GAZETTE', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false, qrSize: 8,
        },
        {
          id: 'n-52k', containerId: 'c2-foot-5', name: 'bulletin_closing', type: 'TXT', path: 'root > bulletin_closing',
          text: '"Une gorgée de café chaud pour accompagner votre traversée de Paris."', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false,
        },
      ],
    },

    // ═══ 3. COURRIER LIVRAISON 报童专送联 ═══
    {
      id: 's5-c3',
      suiteId: 'suite-5',
      screenId: 'd6db0290ca8d4151b72e5052fe0c1692',
      number: 3,
      title: '3. 报童专送联 (Courrier Livraison)',
      subtitle: '专送大单号 / 目的地 / 封签标尺',
      tag: '专送',
      status: 'ready',
      fidelity: true,
      containers: [
        {
          id: 'c3-head-5', type: 'CONT-HEAD', name: '专送报头', title: 'LE COURRIER LITTÉRAIRE',
          tag: 'HEAD', icon: 'local_shipping', desc: '报童速递抬头 + 大单号',
          hardwareOpcodes: ['ESC a 01'], startDotRow: 16, heightDots: 100,
          nodeIds: ['n-53a', 'n-53b', 'n-53c'],
        },
        {
          id: 'c3-addr-5', type: 'CONT-META', name: '目的地容器', title: '送达地址与收件人',
          tag: 'META', icon: 'location_on', desc: '作家协会大厦 / 门铃提示 / 收件人',
          hardwareOpcodes: ['ESC a 00'], startDotRow: 116, heightDots: 120, dividerStyle: 'solid_1px',
          nodeIds: ['n-53d', 'n-53e', 'n-53f', 'n-53g'],
        },
        {
          id: 'c3-body-5', type: 'CONT-BODY', name: '专送明细', title: '三行品项与运费',
          tag: 'BODY', icon: 'inventory_2', desc: '编号品项 / 包装与配送费 / 预付总额',
          hardwareOpcodes: ['ESC 3 24', 'ESC a 00'], startDotRow: 236, heightDots: 160,
          nodeIds: ['n-53h', 'n-53i'],
        },
        {
          id: 'c3-seal-5', type: 'CONT-FOOT', name: '封签标尺容器', title: '§ RUBAN DE SCELLÉ §',
          tag: 'FOOT', icon: 'straighten', desc: '食安封签标尺 + 拒收提示',
          hardwareOpcodes: ['ESC a 01', 'GS V 41'], startDotRow: 396, heightDots: 120, dividerStyle: 'dashed_2x',
          nodeIds: ['n-53j', 'n-53k', 'n-53l'],
        },
      ],
      nodes: [
        {
          id: 'n-53a', containerId: 'c3-head-5', name: 'courrier_kicker', type: 'TXT', path: 'root > courrier_kicker',
          text: '※ LE COURRIER LITTÉRAIRE EXPRESS ※', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false, fontSizePt: 8,
        },
        {
          id: 'n-53b', containerId: 'c3-head-5', name: 'courrier_masthead', type: 'TXT', path: 'root > courrier_masthead',
          text: '左岸报童专送 · 咖啡书卷速递', wrapStyle: 'none', align: 'center', scale: '2x',
          doubleStrike: true, invertPrint: false, fontSizePt: 10,
        },
        {
          id: 'n-53c', containerId: 'c3-head-5', name: 'courrier_order_no', type: 'TXT', path: 'root > courrier_order_no',
          text: '# C - 08', wrapStyle: 'none', align: 'center', scale: '4x',
          doubleStrike: true, invertPrint: false, fontSizePt: 16,
        },
        {
          id: 'n-53d', containerId: 'c3-addr-5', name: 'addr_label', type: 'TXT', path: 'root > addr_label',
          text: 'ADRESSE DE LIVRAISON / 目的地', wrapStyle: 'none', align: 'left', scale: '1x',
          doubleStrike: true, invertPrint: false,
        },
        {
          id: 'n-53e', containerId: 'c3-addr-5', name: 'addr_main', type: 'TXT', path: 'root > addr_main',
          text: '作家协会大厦 7楼 703工作室', wrapStyle: 'none', align: 'left', scale: '1x',
          doubleStrike: true, invertPrint: false, fontSizePt: 10,
        },
        {
          id: 'n-53f', containerId: 'c3-addr-5', name: 'addr_note', type: 'TXT', path: 'root > addr_note',
          text: '(送达门口按门铃 · 挂门把手上无需当面签收)', wrapStyle: 'none', align: 'left', scale: '1x',
          doubleStrike: false, invertPrint: false,
        },
        {
          id: 'n-53g', containerId: 'c3-addr-5', name: 'addr_destinataire', type: 'TXT', path: 'root > addr_destinataire',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
          meta: { lines: [{ l: 'Destinataire:', r: 'M. Sartre (136****5510)' }] },
        },
        {
          id: 'n-53h', containerId: 'c3-body-5', name: 'courrier_items', type: 'TXT', path: 'root > courrier_items',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
          meta: {
            lines: [
              { l: '1. Cold Brew Infusion à Froid x1', r: '45.00', dots: true },
              { l: '2. Brioche Feuilletée Cannelle x2', r: '48.00', dots: true },
              { l: '3. Journal Imprimé du Jour x1', r: '0.00', dots: true },
              { l: 'Sous-total: ¥93.00 · Emballage Kraft: ¥3.00', r: 'Course: ¥5.00' },
            ],
          },
        },
        {
          id: 'n-53i', containerId: 'c3-body-5', name: 'courrier_total', type: 'TXT', path: 'root > courrier_total',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: true, invertPrint: false, fontSizePt: 11,
          meta: { lines: [{ l: 'Total Réglé (已预付结清):', r: '¥ 101.00', bold: true }] },
        },
        {
          id: 'n-53j', containerId: 'c3-seal-5', name: 'seal_label', type: 'TXT', path: 'root > seal_label',
          text: '§ RUBAN DE SCELLÉ DU COURRIER DES LETTRES §', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: true, invertPrint: false,
        },
        {
          id: 'n-53k', containerId: 'c3-seal-5', name: 'seal_ruler', type: 'TXT', path: 'root > seal_ruler',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
          meta: {
            lines: [
              { l: '0cm', r: '5cm', dots: true },
              { l: '5cm', r: '10cm', dots: true },
              { l: '10cm', r: '15cm', dots: true },
            ],
          },
        },
        {
          id: 'n-53l', containerId: 'c3-seal-5', name: 'seal_note', type: 'TXT', path: 'root > seal_note',
          text: '报童食安封口标尺 · 撕损请拒收 · 封存塞纳河畔醇香', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false,
        },
      ],
    },

    // ═══ 4. ATELIER BARISTA 咖啡工坊拆单联 ═══
    {
      id: 's5-c4',
      suiteId: 'suite-5',
      screenId: 'd6db0290ca8d4151b72e5052fe0c1692',
      number: 4,
      title: '4. 咖啡工坊拆单联 (Atelier Barista)',
      subtitle: '萃取工单 / 目标桌台 / 品项大字盒',
      tag: '档口',
      status: 'ready',
      fidelity: true,
      containers: [
        {
          id: 'c4-head-5', type: 'CONT-HEAD', name: '工单头', title: 'BON D\'EXTRACTION 工单头',
          tag: 'HEAD', icon: 'coffee_maker', desc: '工单小字 / 标题 / 时刻与单号',
          hardwareOpcodes: ['ESC a 01'], startDotRow: 16, heightDots: 90,
          nodeIds: ['n-54a', 'n-54b', 'n-54c', 'n-54d'],
        },
        {
          id: 'c4-body-5', type: 'CONT-BODY', name: '品项大字盒', title: '桌台 + 品项 + 数量',
          tag: 'BODY', icon: 'restaurant', desc: 'Table 04 大字 / 品项盒 / QUANTITÉ',
          hardwareOpcodes: ['ESC 3 24', 'ESC a 00'], startDotRow: 106, heightDots: 190,
          nodeIds: ['n-54e', 'n-54f', 'n-54g'],
        },
        {
          id: 'c4-inst-5', type: 'CONT-CALC', name: '萃取指南盒', title: '※ INSTRUCTIONS BARISTA ※',
          tag: 'CALC', icon: 'science', desc: '豆种 / 奶温 / 服务三行指南',
          hardwareOpcodes: ['ESC a 00'], startDotRow: 296, heightDots: 120,
          nodeIds: ['n-54h'],
        },
        {
          id: 'c4-foot-5', type: 'CONT-FOOT', name: '签收行', title: 'Barista 签名与出杯时刻',
          tag: 'FOOT', icon: 'draw', desc: '负责咖啡师 / 出杯时间',
          hardwareOpcodes: ['ESC a 01', 'GS V 41'], startDotRow: 416, heightDots: 60,
          nodeIds: ['n-54i'],
        },
      ],
      nodes: [
        {
          id: 'n-54a', containerId: 'c4-head-5', name: 'barista_kicker', type: 'TXT', path: 'root > barista_kicker',
          text: "BON D'EXTRACTION BARISTA", wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false, fontSizePt: 7.5,
        },
        {
          id: 'n-54b', containerId: 'c4-head-5', name: 'barista_title', type: 'TXT', path: 'root > barista_title',
          text: '手冲与萃取工坊 (Barista)', wrapStyle: 'none', align: 'center', scale: '2x',
          doubleStrike: true, invertPrint: false, fontSizePt: 11,
        },
        {
          id: 'n-54c', containerId: 'c4-head-5', name: 'barista_order_kv', type: 'TXT', path: 'root > barista_order_kv',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
          meta: { lines: [{ l: '19:42:15', r: 'ORDRE #088', bold: true }] },
        },
        {
          id: 'n-54d', containerId: 'c4-head-5', name: 'barista_target_kv', type: 'TXT', path: 'root > barista_target_kv',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
          meta: { lines: [{ l: 'TABLE CIBLE', r: '2 Personnes' }] },
        },
        {
          id: 'n-54e', containerId: 'c4-body-5', name: 'barista_table_big', type: 'TXT', path: 'root > barista_table_big',
          text: 'Table 04', wrapStyle: 'none', align: 'left', scale: '4x',
          doubleStrike: true, invertPrint: false, fontSizePt: 14,
          meta: { subtext: 'Extraction: Standard (5 min)' },
        },
        {
          id: 'n-54f', containerId: 'c4-body-5', name: 'barista_item_box', type: 'TXT', path: 'root > barista_item_box',
          text: 'QUANTITÉ: 2', wrapStyle: 'standard_border', align: 'center', scale: '2x',
          doubleStrike: true, invertPrint: false, fontSizePt: 12,
          meta: { boxTop: "Café Crème au Lait d'Avoine", boxBottom: '[ 燕麦奶拿铁咖啡 · 双份浓缩 ]' },
        },
        {
          id: 'n-54g', containerId: 'c4-body-5', name: 'barista_spare', type: 'TXT', path: 'root > barista_spare',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
        },
        {
          id: 'n-54h', containerId: 'c4-inst-5', name: 'barista_instructions', type: 'TXT', path: 'root > barista_instructions',
          text: '※ INSTRUCTIONS BARISTA / 萃取指南 ※\n• GRAINS: 耶加雪菲日晒 浅中烘焙 (Floral)\n• LAIT: 燕麦奶 65°C 微泡薄奶盖\n• SERVICE: 搭配黄铜托盘与苏打润口水', wrapStyle: 'stamp_voucher', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false, fontSizePt: 8.5,
        },
        {
          id: 'n-54i', containerId: 'c4-foot-5', name: 'barista_sign_row', type: 'TXT', path: 'root > barista_sign_row',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
          meta: { lines: [{ l: 'Barista en Charge: _______', r: 'Sortie: 19:48' }] },
        },
      ],
    },

    // ═══ 5. RELECTURE DU PASSÉ 传菜总编复核联 ═══
    {
      id: 's5-c5',
      suiteId: 'suite-5',
      screenId: 'd6db0290ca8d4151b72e5052fe0c1692',
      number: 5,
      title: '5. 传菜总编复核联 (Relecture du Passé)',
      subtitle: '出品出库校对 / 划单方括号 / 出品站位',
      tag: '传菜',
      status: 'ready',
      fidelity: true,
      containers: [
        {
          id: 'c5-head-5', type: 'CONT-HEAD', name: '复核头', title: 'CONTRÔLE ÉDITORIAL 复核头',
          tag: 'HEAD', icon: 'fact_check', desc: '校对小字 / 标题 / 副题',
          hardwareOpcodes: ['ESC a 01'], startDotRow: 16, heightDots: 90,
          nodeIds: ['n-55a', 'n-55b', 'n-55c'],
        },
        {
          id: 'c5-meta-5', type: 'CONT-META', name: '去向行', title: 'Destination / Serveur',
          tag: 'META', icon: 'route', desc: '桌台与服务员',
          hardwareOpcodes: ['ESC a 00'], startDotRow: 106, heightDots: 60, dividerStyle: 'solid_1px',
          nodeIds: ['n-55d', 'n-55e'],
        },
        {
          id: 'c5-body-5', type: 'CONT-BODY', name: '划单清单', title: '方括号划单 + 站位',
          tag: 'BODY', icon: 'checklist', desc: '[ ] 品项 × 数量 / 出品站位',
          hardwareOpcodes: ['ESC 3 24', 'ESC a 00'], startDotRow: 166, heightDots: 160,
          nodeIds: ['n-55f'],
        },
        {
          id: 'c5-val-5', type: 'CONT-CALC', name: '复核确认盒', title: 'Validation 盒',
          tag: 'CALC', icon: 'verified', desc: '盘温与餐具双确认',
          hardwareOpcodes: ['ESC a 02'], startDotRow: 326, heightDots: 90,
          nodeIds: ['n-55g'],
        },
        {
          id: 'c5-foot-5', type: 'CONT-FOOT', name: '结语', title: '服务引语',
          tag: 'FOOT', icon: 'format_quote', desc: '前厅箴言落款',
          hardwareOpcodes: ['ESC a 01', 'GS V 41'], startDotRow: 416, heightDots: 60,
          nodeIds: ['n-55h'],
        },
      ],
      nodes: [
        {
          id: 'n-55a', containerId: 'c5-head-5', name: 'relecture_kicker', type: 'TXT', path: 'root > relecture_kicker',
          text: 'CONTRÔLE ÉDITORIAL DU SERVICE', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false, fontSizePt: 7.5,
        },
        {
          id: 'n-55b', containerId: 'c5-head-5', name: 'relecture_title', type: 'TXT', path: 'root > relecture_title',
          text: '出品出库校对 · 总编复核联', wrapStyle: 'none', align: 'center', scale: '2x',
          doubleStrike: true, invertPrint: false, fontSizePt: 10,
        },
        {
          id: 'n-55c', containerId: 'c5-head-5', name: 'relecture_sub', type: 'TXT', path: 'root > relecture_sub',
          text: 'Relecture Minutieuse Avant Table', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false,
        },
        {
          id: 'n-55d', containerId: 'c5-meta-5', name: 'relecture_dest_kv', type: 'TXT', path: 'root > relecture_dest_kv',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
          meta: { lines: [{ l: 'Destination:', r: 'Table 04', bold: true }] },
        },
        {
          id: 'n-55e', containerId: 'c5-meta-5', name: 'relecture_serveur_kv', type: 'TXT', path: 'root > relecture_serveur_kv',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
          meta: { lines: [{ l: 'Serveur: Simone', r: '19:43:10' }] },
        },
        {
          id: 'n-55f', containerId: 'c5-body-5', name: 'relecture_checklist', type: 'TXT', path: 'root > relecture_checklist',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
          meta: {
            lines: [
              { l: '[ ]  Café Crème Avoine × 2', r: 'Barista / 咖啡台' },
              { l: '[ ]  Croissant Beurre × 2', r: 'Fournil / 烘焙坊', note: '温盘出品 · 配手工杏桃果酱小碟' },
              { l: '[ ]  Tartine Chèvre Miel × 1', r: 'Cuisine / 简餐' },
              { l: '[ ]  Thé Noir Fumé × 1', r: 'Cave / 茶水台' },
            ],
          },
        },
        {
          id: 'n-55g', containerId: 'c5-val-5', name: 'relecture_validation_box', type: 'TXT', path: 'root > relecture_validation_box',
          text: 'Température Validée [✓] · Serviette & Cuillère [✓]', wrapStyle: 'standard_border', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false, fontSizePt: 8.5,
          meta: { boxTop: "Validation de l'Assiette & de la Tasse" },
        },
        {
          id: 'n-55h', containerId: 'c5-foot-5', name: 'relecture_closing', type: 'TXT', path: 'root > relecture_closing',
          text: '"Le service en salle est la publication finale de notre savoir-faire."', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false,
        },
      ],
    },

    // ═══ 6. JOURNAL DE CAISSE 晚间日记对账联 ═══
    {
      id: 's5-c6',
      suiteId: 'suite-5',
      screenId: 'd6db0290ca8d4151b72e5052fe0c1692',
      number: 6,
      title: '6. 晚间日记对账联 (Journal de Caisse)',
      subtitle: '版块营收归集 / 支付媒介 / 净实收大字',
      tag: '对账',
      status: 'ready',
      fidelity: true,
      containers: [
        {
          id: 'c6-head-5', type: 'CONT-HEAD', name: '对账头', title: 'BILAN & CHRONIQUE 对账头',
          tag: 'HEAD', icon: 'menu_book', desc: '决算小字 / 标题 / 班次行',
          hardwareOpcodes: ['ESC a 01'], startDotRow: 16, heightDots: 100,
          nodeIds: ['n-56a', 'n-56b', 'n-56c', 'n-56d'],
        },
        {
          id: 'c6-body-5', type: 'CONT-BODY', name: '营收归集', title: '版块营收与支付媒介',
          tag: 'BODY', icon: 'account_balance_wallet', desc: '两组编号两栏行',
          hardwareOpcodes: ['ESC 3 24', 'ESC a 00'], startDotRow: 116, heightDots: 210,
          nodeIds: ['n-56e', 'n-56f', 'n-56g'],
        },
        {
          id: 'c6-calc-5', type: 'CONT-CALC', name: '净实收区', title: '毛收 / 扣减 / 净实收大字',
          tag: 'CALC', icon: 'calculate', desc: '毛收与会员扣减 / 净实收加粗行',
          hardwareOpcodes: ['ESC a 02', 'ESC E 01'], startDotRow: 326, heightDots: 110, dividerStyle: 'solid_1px',
          nodeIds: ['n-56h', 'n-56i'],
        },
        {
          id: 'c6-foot-5', type: 'CONT-FOOT', name: '签署与散列', title: '双签 + 报章散列',
          tag: 'FOOT', icon: 'draw', desc: '值班双签 / HASH 行',
          hardwareOpcodes: ['ESC a 01', 'GS V 41'], startDotRow: 436, heightDots: 90,
          nodeIds: ['n-56j', 'n-56k'],
        },
      ],
      nodes: [
        {
          id: 'n-56a', containerId: 'c6-head-5', name: 'caisse_kicker', type: 'TXT', path: 'root > caisse_kicker',
          text: 'BILAN & CHRONIQUE DE FERMETURE', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false, fontSizePt: 7.5,
        },
        {
          id: 'n-56b', containerId: 'c6-head-5', name: 'caisse_title', type: 'TXT', path: 'root > caisse_title',
          text: '左岸收银日记 · 晚班财务清单', wrapStyle: 'none', align: 'center', scale: '2x',
          doubleStrike: true, invertPrint: false, fontSizePt: 10,
        },
        {
          id: 'n-56c', containerId: 'c6-head-5', name: 'caisse_session', type: 'TXT', path: 'root > caisse_session',
          text: 'Soirée Littéraire (15:00 - 23:00) • Caisse Saint-Germain', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false,
        },
        {
          id: 'n-56d', containerId: 'c6-head-5', name: 'caisse_cashier_kv', type: 'TXT', path: 'root > caisse_cashier_kv',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
          meta: { lines: [{ l: 'Caissier Rédacteur: Simone (04)', r: 'Date: 26/09/2026' }] },
        },
        {
          id: 'n-56e', containerId: 'c6-body-5', name: 'caisse_recettes_label', type: 'TXT', path: 'root > caisse_recettes_label',
          text: 'Recettes par Section (版块营收归集):', wrapStyle: 'none', align: 'left', scale: '1x',
          doubleStrike: true, invertPrint: false, fontSizePt: 8.5,
        },
        {
          id: 'n-56f', containerId: 'c6-body-5', name: 'caisse_recettes_rows', type: 'TXT', path: 'root > caisse_recettes_rows',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
          meta: {
            lines: [
              { l: '1. Salon Intérieur & Terrasse (堂食56单)', r: '¥ 4,820.00', dots: true },
              { l: '2. Courrier Livré (外卖34单)', r: '¥ 2,910.00', dots: true },
              { l: '3. Bulletin Express (自提22单)', r: '¥ 1,430.00', dots: true },
            ],
          },
        },
        {
          id: 'n-56g', containerId: 'c6-body-5', name: 'caisse_reglement', type: 'TXT', path: 'root > caisse_reglement',
          text: 'Moyens de Règlement (支付媒介):', wrapStyle: 'none', align: 'left', scale: '1x',
          doubleStrike: true, invertPrint: false,
          meta: {
            lines: [
              { l: 'WeChat Pay (微信支付)', r: '¥ 5,640.00', dots: true },
              { l: 'Alipay (支付宝)', r: '¥ 2,380.00', dots: true },
              { l: "Compte d'Auteur VIP (文学储值卡)", r: '¥ 880.00', dots: true },
              { l: 'Espèces en Tiroir (现金)', r: '¥ 260.00', dots: true },
            ],
          },
        },
        {
          id: 'n-56h', containerId: 'c6-calc-5', name: 'caisse_brut_rows', type: 'TXT', path: 'root > caisse_brut_rows',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
          meta: {
            lines: [
              { l: 'Chiffre Brut de la Soirée:', r: '¥ 9,160.00' },
              { l: 'Remises Membres & Offres:', r: '-¥ 310.00' },
            ],
          },
        },
        {
          id: 'n-56i', containerId: 'c6-calc-5', name: 'caisse_net_total', type: 'TXT', path: 'root > caisse_net_total',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: true, invertPrint: false, fontSizePt: 11.5,
          meta: { lines: [{ l: 'TOTAL NET ACQUITTÉ (净实收):', r: '¥ 8,850.00', bold: true }] },
        },
        {
          id: 'n-56j', containerId: 'c6-foot-5', name: 'caisse_visa_rows', type: 'TXT', path: 'root > caisse_visa_rows',
          text: 'Visa Barista/Caissier: ____________\nVisa Gérant de Nuit: ____________', wrapStyle: 'none', align: 'left', scale: '1x',
          doubleStrike: false, invertPrint: false,
        },
        {
          id: 'n-56k', containerId: 'c6-foot-5', name: 'caisse_hash', type: 'TXT', path: 'root > caisse_hash',
          text: 'HASH: PARIS-RIVE-GAUCHE-EDITION-2026-N904', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false, fontSizePt: 8.5,
        },
      ],
    },

    // ═══ 7. ÉPREUVE D'IMPRIMERIE 活字印刷自检联 ═══
    {
      id: 's5-c7',
      suiteId: 'suite-5',
      screenId: 'd6db0290ca8d4151b72e5052fe0c1692',
      number: 7,
      title: "7. 活字印刷自检联 (Épreuve d'Imprimerie)",
      subtitle: '字库与压力自检 / 密度梯度 / 圆筒温度',
      tag: '自检',
      status: 'ready',
      fidelity: true,
      containers: [
        {
          id: 'c7-head-5', type: 'CONT-HEAD', name: '自检头', title: 'TEST DE FONTE 自检头',
          tag: 'HEAD', icon: 'print', desc: '测试小字 / 标题 / 硬件参数行',
          hardwareOpcodes: ['ESC a 01'], startDotRow: 16, heightDots: 90,
          nodeIds: ['n-57a', 'n-57b', 'n-57c'],
        },
        {
          id: 'c7-trame-5', type: 'CONT-META', name: '压力梯纹', title: 'TRAME DE PRESSION 梯纹带',
          tag: 'META', icon: 'grain', desc: '梯纹标注 + 实线带 + 横向标尺',
          hardwareOpcodes: ['ESC *'], startDotRow: 106, heightDots: 90,
          nodeIds: ['n-57d', 'n-57e', 'n-57f'],
        },
        {
          id: 'c7-casse-5', type: 'CONT-BODY', name: '字库样张', title: 'CASSE TYPOGRAPHIQUE',
          tag: 'BODY', icon: 'abc', desc: '大小写字库 / 诗句 / 诗性符号',
          hardwareOpcodes: ['ESC 3 24', 'ESC a 00'], startDotRow: 196, heightDots: 130,
          nodeIds: ['n-57g', 'n-57h', 'n-57i', 'n-57j', 'n-57k'],
        },
        {
          id: 'c7-grad-5', type: 'CONT-CALC', name: '密度梯度带', title: 'GRADATION DE DENSITÉ',
          tag: 'CALC', icon: 'opacity', desc: '四级密度色带',
          hardwareOpcodes: ['ESC *'], startDotRow: 326, heightDots: 80,
          nodeIds: ['n-57l', 'n-57m'],
        },
        {
          id: 'c7-meta-5', type: 'CONT-PERK', name: '圆筒参数', title: '温度 / 走纸 / 裁切周期',
          tag: 'PERK', icon: 'speed', desc: '三行两栏参数',
          hardwareOpcodes: ['ESC a 00'], startDotRow: 406, heightDots: 90,
          nodeIds: ['n-57n'],
        },
        {
          id: 'c7-foot-5', type: 'CONT-FOOT', name: '合格章盒', title: 'CONFORME 合格盒',
          tag: 'FOOT', icon: 'verified', desc: '自检合格结论盒',
          hardwareOpcodes: ['ESC a 01', 'GS V 41'], startDotRow: 496, heightDots: 60,
          nodeIds: ['n-57o'],
        },
      ],
      nodes: [
        {
          id: 'n-57a', containerId: 'c7-head-5', name: 'epreuve_kicker', type: 'TXT', path: 'root > epreuve_kicker',
          text: 'TEST DE FONTE ET DE PRESSION', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false, fontSizePt: 7.5,
        },
        {
          id: 'n-57b', containerId: 'c7-head-5', name: 'epreuve_title', type: 'TXT', path: 'root > epreuve_title',
          text: '左岸报章活字点阵硬件自检', wrapStyle: 'none', align: 'center', scale: '2x',
          doubleStrike: true, invertPrint: false, fontSizePt: 11,
        },
        {
          id: 'n-57c', containerId: 'c7-head-5', name: 'epreuve_hw_line', type: 'TXT', path: 'root > epreuve_hw_line',
          text: '80mm Tête Thermique 203 DPI (576 Dots Line)', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false,
        },
        {
          id: 'n-57d', containerId: 'c7-trame-5', name: 'trame_label', type: 'TXT', path: 'root > trame_label',
          text: 'TRAME DE PRESSION JOURNAL 203 DPI (8 PTS/MM)', wrapStyle: 'none', align: 'center', scale: '1x',
          doubleStrike: true, invertPrint: false,
        },
        {
          id: 'n-57e', containerId: 'c7-trame-5', name: 'trame_band', type: 'TXT', path: 'root > trame_band',
          text: '▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓', wrapStyle: 'none', align: 'left', scale: '1x',
          doubleStrike: true, invertPrint: false, fontSizePt: 8.5,
        },
        {
          id: 'n-57f', containerId: 'c7-trame-5', name: 'trame_ruler', type: 'TXT', path: 'root > trame_ruler',
          text: '0mm     18mm     36mm     54mm     72mm', wrapStyle: 'none', align: 'left', scale: '1x',
          doubleStrike: false, invertPrint: false, fontSizePt: 8,
        },
        {
          id: 'n-57g', containerId: 'c7-casse-5', name: 'casse_label', type: 'TXT', path: 'root > casse_label',
          text: 'CASSE TYPOGRAPHIQUE & CARACTÈRES:', wrapStyle: 'none', align: 'left', scale: '1x',
          doubleStrike: true, invertPrint: false,
        },
        {
          id: 'n-57h', containerId: 'c7-casse-5', name: 'casse_upper', type: 'TXT', path: 'root > casse_upper',
          text: 'ABCDEFGHIJKLM NOPQRSTUVWXYZ', wrapStyle: 'none', align: 'left', scale: '1x',
          doubleStrike: false, invertPrint: false, fontSizePt: 11,
        },
        {
          id: 'n-57i', containerId: 'c7-casse-5', name: 'casse_lower', type: 'TXT', path: 'root > casse_lower',
          text: 'abcdefghijklm nopqrstuvwxyz', wrapStyle: 'none', align: 'left', scale: '1x',
          doubleStrike: false, invertPrint: false, fontSizePt: 11,
        },
        {
          id: 'n-57j', containerId: 'c7-casse-5', name: 'casse_poetry', type: 'TXT', path: 'root > casse_poetry',
          text: 'Poésie Française: "La liberté commence où finit le bruit"', wrapStyle: 'none', align: 'left', scale: '1x',
          doubleStrike: false, invertPrint: false,
        },
        {
          id: 'n-57k', containerId: 'c7-casse-5', name: 'casse_symbols', type: 'TXT', path: 'root > casse_symbols',
          text: 'Symboles Poétiques: § ※ ❖ ✦ ❦ [✓] [ ] — . . .', wrapStyle: 'none', align: 'left', scale: '1x',
          doubleStrike: false, invertPrint: false,
        },
        {
          id: 'n-57l', containerId: 'c7-grad-5', name: 'grad_label', type: 'TXT', path: 'root > grad_label',
          text: 'GRADATION DE DENSITÉ DU CYLINDRE:', wrapStyle: 'none', align: 'left', scale: '1x',
          doubleStrike: true, invertPrint: false,
        },
        {
          id: 'n-57m', containerId: 'c7-grad-5', name: 'grad_bands', type: 'TXT', path: 'root > grad_bands',
          text: '████████████████████████████████████████\n▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓\n▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒\n░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░', wrapStyle: 'none', align: 'left', scale: '1x',
          doubleStrike: false, invertPrint: false, fontSizePt: 8.5,
        },
        {
          id: 'n-57n', containerId: 'c7-meta-5', name: 'epreuve_params', type: 'TXT', path: 'root > epreuve_params',
          text: '', wrapStyle: 'none', align: 'left', scale: '1x', doubleStrike: false, invertPrint: false,
          meta: {
            lines: [
              { l: 'TEMPÉRATURE CYLINDRE:', r: '35.8 °C (OPTIMALE)' },
              { l: 'RÉGULARITÉ DU ROULEAU:', r: '100% CONSTANT' },
              { l: 'CYCLE MASSICOT GUILLOTINE:', r: '194,820 / 1,500,000' },
            ],
          },
        },
        {
          id: 'n-57o', containerId: 'c7-foot-5', name: 'epreuve_conforme_box', type: 'TXT', path: 'root > epreuve_conforme_box',
          text: "[ ÉPREUVE D'IMPRIMERIE CONFORME • QUALITÉ GAZETTE ATTEINTE ]", wrapStyle: 'standard_border', align: 'center', scale: '1x',
          doubleStrike: false, invertPrint: false, fontSizePt: 8.5,
        },
      ],
    },
  ],
};

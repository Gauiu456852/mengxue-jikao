/* 孟學輯考 · 資料骨架
 * 章句原文以《孟子》通行本為據；注家文字為節錄或據原書撮述，
 * 「節錄」與「述要」在介面中分別標示。所有引用以原書及整理本為準。
 */
window.MENG = {
  meta: {
    title: '孟學輯考',
    subtitle: '歷代《孟子》詮釋輯要',
    edition: '丙午冬 · 全章六代對讀本',
    note: '本站為教學與研究展示，按《孟子》全書章目收錄章句與六代章級解讀；注文節錄與編者撮述分別標示，不取代原書。'
  },

  eras: [
    {
      id: 'preqin',
      name: '先秦',
      range: '前 770 — 前 221',
      roman: 'I',
      seal: '諸子',
      color: '#7a5a3c',
      desc: '諸子並作，尚無系統注孟之作。此段所錄，多為同時代諸子或《孟子》書中論敵的對讀，以見問題在原初語境中的張力。'
    },
    {
      id: 'han',
      name: '兩漢',
      range: '前 202 — 220',
      roman: 'II',
      seal: '章句',
      color: '#8d4a34',
      desc: '章句訓詁與天人政治之學興盛。趙岐《孟子章句》奠定注孟典範，王充、董仲舒等則從批判或宇宙論角度回應孟子。'
    },
    {
      id: 'weijin',
      name: '魏晉至隋唐',
      range: '220 — 907',
      roman: 'III',
      seal: '道統',
      color: '#4f6157',
      desc: '玄學、佛學與古文運動並行。孟子地位漸升，韓愈、李翱等以道統與心性重估孟子，注疏、音義之學亦漸興。'
    },
    {
      id: 'songyuanming',
      name: '宋元明',
      range: '960 — 1644',
      roman: 'IV',
      seal: '性理',
      color: '#3d5668',
      desc: '理學與心學先後興起，朱熹《集注》成為科舉定本，陸王心學另闢詮釋路徑，元代朱學也在辨疑中展開。'
    },
    {
      id: 'qing',
      name: '清',
      range: '1644 — 1912',
      roman: 'V',
      seal: '樸學',
      color: '#7b5a2e',
      desc: '考據學極盛。焦循、戴震、王夫之、黃生等從文字、制度、氣論與人情重新審視《孟子》，方法自覺空前。'
    },
    {
      id: 'modern',
      name: '現代',
      range: '1912 — 今',
      roman: 'VI',
      seal: '新詮',
      color: '#6d3b3b',
      desc: '文獻學、哲學、思想史與比較哲學多路並進，既重文本還原，也重主體性、民主與全球倫理的再詮釋。'
    }
  ],

  dimensions: [
    { key: 'philology', name: '訓詁考據', short: '訓詁', desc: '字詞、聲韻、版本與名物制度的考證' },
    { key: 'metaphysics', name: '義理天道', short: '義理', desc: '天理、性體、天道與超越依據的闡發' },
    { key: 'politics', name: '政治實踐', short: '政治', desc: '王道、民本、君臣與制度秩序的關切' },
    { key: 'mind', name: '心性工夫', short: '心性', desc: '心、性、情、才與修養工夫的辨析' },
    { key: 'critique', name: '批判反思', short: '批判', desc: '對權威注疏、專制秩序或時代思潮的質疑' },
    { key: 'modern', name: '現代轉譯', short: '現代', desc: '以現代學術、比較哲學或公共議題重述' }
  ],

  volumes: [
    {
      id: 'lhw', no: '卷一', numeral: '一', title: '梁惠王',
      theme: '義利 · 王道 · 革命', color: '#70503c', color2: '#936b50',
      blurb: '孟子與梁惠王、齊宣王問對，仁義與功利的正面交鋒。'
    },
    {
      id: 'gsc', no: '卷二', numeral: '二', title: '公孫丑',
      theme: '浩氣 · 人和 · 王霸', color: '#405b54', color2: '#5f7d72',
      blurb: '養氣、知言與天時地利之辨，孟子政治與心性論的樞紐。'
    },
    {
      id: 'twg', no: '卷三', numeral: '三', title: '滕文公',
      theme: '井田 · 分工 · 大丈夫', color: '#5b4d68', color2: '#7d6b8b',
      blurb: '從井田、庠序到士人氣節，孟子對戰國社會秩序的回應。'
    },
    {
      id: 'll', no: '卷四', numeral: '四', title: '離婁',
      theme: '規矩 · 仁政 · 人禽', color: '#7a4b3a', color2: '#9b6a54',
      blurb: '規矩法度、民心向背與人禽之辨，短章中見大體。'
    },
    {
      id: 'wz', no: '卷五', numeral: '五', title: '萬章',
      theme: '天命 · 禪讓 · 聖人', color: '#3f5565', color2: '#5e7788',
      blurb: '堯舜禪讓、天命民心與聖人氣象，經史之間的追問。'
    },
    {
      id: 'gz', no: '卷六', numeral: '六', title: '告子',
      theme: '性善 · 才情 · 成聖', color: '#6a5635', color2: '#8d7548',
      blurb: '人性論的核心戰場：性、才、情、氣與人人可為堯舜。'
    },
    {
      id: 'jx', no: '卷七', numeral: '七', title: '盡心',
      theme: '知天 · 立命 · 民貴', color: '#4c4a3b', color2: '#6d6a54',
      blurb: '盡心知性、修身立命與民貴君輕，孟學的終極關懷。'
    }
  ],

  chapters: []
};

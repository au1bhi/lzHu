---
layout: archive
title: "简历"
permalink: /zh/cv/
lang: zh
translation: /cv/
classes: cv
toc: true
lead: "教育、项目、实践经历、竞赛获奖与技术技能，并提供中英文完整介绍下载。"
---

{% include base_path %}
{% comment %}
  The body below is rendered from _data/cv_web.json (python3 scripts/export_cv_web.py),
  the same bilingual registry as the PDF profiles. Do not write CV facts here.
{% endcomment %}

<h2 id="download">完整介绍下载</h2>

<p>完整介绍涵盖教育背景、研究方向、项目、技术经历、竞赛获奖、组织活动与技能，提供中文和英文两个 PDF 版本。</p>

<div class="download-grid">
  <a class="download-card" href="{{ base_path }}/assets/pdf/full/Lizhong_Hu_CV_zh.pdf" data-dl-key="dl:cv_zh">
    <span class="download-card__badge">PDF</span>
    <span class="download-card__body">
      <span class="download-card__title">中文完整介绍</span>
      <span class="download-card__note">简体中文 · PDF</span>
    </span>
    <span class="download-card__icon">{% include icon.html name="download" %}</span>
  </a>
  <a class="download-card" href="{{ base_path }}/assets/pdf/full/Lizhong_Hu_CV_en.pdf" data-dl-key="dl:cv_en">
    <span class="download-card__badge">PDF</span>
    <span class="download-card__body">
      <span class="download-card__title">Complete Profile in English</span>
      <span class="download-card__note">English · PDF</span>
    </span>
    <span class="download-card__icon">{% include icon.html name="download" %}</span>
  </a>
</div>

{% include cv-web.html lang="zh" order="1,0,2" %}

<h2 id="cv-ai">简历问答</h2>

<div id="cv-ai-box" class="edge-card">
  <div class="edge-card__head">
    <h3 class="edge-card__title">快速提问</h3>
    <span class="edge-card__meta">仅依据本页简历内容回答</span>
  </div>
  <form class="edge-form">
    <div class="edge-presets">
      <button type="button" class="edge-chip">亚运会期间具体负责哪些工作？</button>
      <button type="button" class="edge-chip">NoteLLM 的引用校验是怎么做的？</button>
      <button type="button" class="edge-chip">有哪些算法竞赛经历和成绩？</button>
    </div>
    <div class="edge-form__row">
      <input class="edge-input" type="text" name="question" maxlength="300" placeholder="想了解哪段经历、项目或技能？直接问就行…" required>
      <button class="edge-btn" type="submit">提问</button>
    </div>
  </form>
  <div class="edge-answer" hidden></div>
</div>

<h2 id="cv-contact">在线留言</h2>

<div id="cv-contact-box" class="edge-card">
  <div class="edge-card__head">
    <h3 class="edge-card__title">给我留言</h3>
    <span class="edge-card__meta">如需回复，留一下邮箱或微信即可</span>
  </div>
  <form class="edge-form">
    <div class="edge-form__grid2">
      <input class="edge-input" type="text" name="name" maxlength="80" placeholder="称呼 *" required>
      <input class="edge-input" type="text" name="contact" maxlength="120" placeholder="邮箱或微信号（选填）">
    </div>
    <textarea class="edge-textarea" name="message" maxlength="1200" placeholder="想说的话 *" required></textarea>
    <div class="cf-turnstile-host"></div>
    <div class="edge-form__row">
      <span class="edge-status" aria-live="polite"></span>
      <button class="edge-btn" type="submit">发送</button>
    </div>
  </form>
</div>

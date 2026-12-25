<?php
$initialCategory = array_key_first($portfolioCategories);
$initialDescription = $initialCategory !== null
    ? ($portfolioCategories[$initialCategory]['description'] ?? '')
    : '';

$pageData = [
    'ui' => $content['ui'],
    'github' => $content['github'],
    'techStack' => array_values($content['tech_stack']),
    'categories' => $portfolioCategories,
    'analytics' => [
        'visitors' => $visitorAnalytics,
    ],
];
?>
<nav class="nav-links" aria-label="Portfolio categories">
<?php foreach ($portfolioCategories as $key => $category): ?>
  <a href="#<?= e($key) ?>" data-category="<?= e($key) ?>"<?= $key === 'industry_experiences' ? ' class="active" aria-current="page"' : '' ?>><?= e($category['label']) ?></a>
<?php endforeach; ?>
</nav>

<div id="categoryDescription" class="category-description active"><?= e($initialDescription) ?></div>
<div id="groupingFilter" class="grouping-filter"></div>

<div class="portfolio-list-wrapper" hidden>
  <div class="portfolio-list-header" aria-hidden="true">
    <div class="portfolio-list-header-main">
      <span>MODE</span>
      <span>GROUP</span>
      <span>NAME</span>
    </div>
    <span class="portfolio-list-header-actions">ACTIONS</span>
  </div>
  <div class="portfolio-list" id="portfolioList" role="list"></div>
</div>

<div id="industryTimeline" class="industry-timeline" hidden></div>

<script id="portfolio-data" type="application/json"><?= encode_json_for_html($pageData) ?></script>
    </div>
  </section>
</div>

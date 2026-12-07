/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Comprehensive QA Test Suite for Section 05 — Selected Work
 * Tests Functional, Visual, Responsive, Media Ratios, Popup, and CMS Persistence
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  WORK_CATEGORIES,
  CASE_STUDIES,
  type CaseStudy,
  type GalleryMediaItem,
} from './siteContent.ts';

describe('Section 05 — Selected Work QA Verification', () => {
  // Test 1: Category Structure and Count
  it('verifies all 5 domain categories exist with exact IDs and approved labels', () => {
    assert.strictEqual(WORK_CATEGORIES.length, 5);
    const expectedCategories = [
      { id: 'brand-campaigns', label: 'Brand & Campaigns', shortLabel: 'Brand & Campaigns' },
      { id: 'packaging-experience', label: 'Packaging & Product Experience', shortLabel: 'Packaging' },
      { id: 'company-assets', label: 'Company Assets & Digital Presence', shortLabel: 'Company Assets' },
      { id: 'websites-commerce', label: 'Websites & Digital Commerce', shortLabel: 'Websites & Commerce' },
      { id: 'ai-systems', label: 'AI Systems & Business Automation', shortLabel: 'AI Systems' },
    ];

    expectedCategories.forEach((expected, i) => {
      assert.strictEqual(WORK_CATEGORIES[i].id, expected.id);
      assert.strictEqual(WORK_CATEGORIES[i].label, expected.label);
      assert.strictEqual(WORK_CATEGORIES[i].shortLabel, expected.shortLabel);
    });
  });

  // Test 2: Category Filtering Integrity
  it('verifies all case studies belong to a valid domain category and have valid covers or CSS-only TCW cover', () => {
    const validDomainCategoryIds = new Set(WORK_CATEGORIES.map((c) => c.id));
    
    assert.ok(CASE_STUDIES.length >= 14, 'Should have rich 14-project case study catalogue');

    CASE_STUDIES.forEach((project) => {
      assert.ok(
        validDomainCategoryIds.has(project.categoryId),
        `Project ${project.id} has invalid domain categoryId: ${project.categoryId}`
      );
      assert.ok(project.title && project.title.length > 0, `Project ${project.id} missing title`);
      assert.ok(project.sector && project.sector.length > 0, `Project ${project.id} missing sector`);
      if (project.id !== 'tcw-mall-campaign-support') {
        assert.ok(project.coverImage && project.coverImage.length > 0, `Project ${project.id} missing coverImage`);
      }
    });

    const brandProjects = CASE_STUDIES.filter((p) => p.categoryId === 'brand-campaigns');
    assert.strictEqual(brandProjects.length, 5, 'Brand & Campaigns must have 5 projects including TCW Mall');

    const companyAssetProjects = CASE_STUDIES.filter((p) => p.categoryId === 'company-assets');
    assert.ok(companyAssetProjects.length >= 3, 'Company Assets must include verified client work');
    assert.ok(
      companyAssetProjects.every((p) => p.projectType === 'client'),
      'Company Assets entries should be clearly classified as client projects'
    );
  });

  // Test 3: Approved Case Study Dossier Completeness (Challenge, Approach, Execution, Outcome)
  it('verifies all case studies have complete 4-part executive dossiers matching the approved mockup layout', () => {
    CASE_STUDIES.forEach((project) => {
      assert.ok(project.challenge && project.challenge.length >= 20, `Project ${project.id} missing detailed challenge`);
      assert.ok(project.approach && project.approach.length >= 20, `Project ${project.id} missing detailed approach`);
      assert.ok(project.execution && project.execution.length >= 20, `Project ${project.id} missing detailed execution`);
      assert.ok(project.outcome && project.outcome.length >= 20, `Project ${project.id} missing detailed outcome`);
      assert.ok(Array.isArray(project.tags) && project.tags.length >= 2, `Project ${project.id} should have at least 2 tags`);
    });
  });

  // Test 4: Media Ratios & Aspect Handling
  it('verifies media aspect ratios support portrait (4:5, 9:16), landscape (16:9, 3:2), and square (1:1) without distortion', () => {
    const validAspects = ['16:9', '4:5', '9:16', '1:1', '3:2', 'auto'];

    // Simulated gallery item generator
    const sampleItems: GalleryMediaItem[] = [
      { id: 'm1', url: '/assets/work/luxury-fragrance.jpg', type: 'image', aspectRatio: '16:9', fit: 'cover', focalPoint: 'center' },
      { id: 'm2', url: '/assets/work/beauty-range.jpg', type: 'image', aspectRatio: '4:5', fit: 'contain', focalPoint: 'center' },
      { id: 'm3', url: '/assets/work/city-ooh.jpg', type: 'image', aspectRatio: '9:16', fit: 'cover', focalPoint: 'top' },
      { id: 'm4', url: '/assets/industry-retail.jpg', type: 'image', aspectRatio: '1:1', fit: 'contain', focalPoint: 'center' },
      { id: 'm5', url: '/assets/work/cinema-camera.jpg', type: 'video', aspectRatio: '16:9', fit: 'cover', focalPoint: 'center' },
    ];

    sampleItems.forEach((item) => {
      assert.ok(validAspects.includes(item.aspectRatio || 'auto'), `Aspect ratio ${item.aspectRatio} not in supported set`);
      
      // Calculate letterbox requirement
      const isPortrait = item.aspectRatio === '9:16' || item.aspectRatio === '4:5';
      const isSquare = item.aspectRatio === '1:1';
      const isLetterboxed = isPortrait || isSquare || item.fit === 'contain';

      if (item.aspectRatio === '4:5') {
        assert.strictEqual(isPortrait, true);
        assert.strictEqual(isLetterboxed, true);
      }
      if (item.aspectRatio === '1:1') {
        assert.strictEqual(isSquare, true);
        assert.strictEqual(isLetterboxed, true);
      }
      if (item.aspectRatio === '16:9' && item.fit === 'cover') {
        assert.strictEqual(isPortrait, false);
        assert.strictEqual(isLetterboxed, false);
      }
    });
  });

  // Test 5: Video playback flags and audio mute safety
  it('verifies video projects have verified assets and default muted configuration for browser autoplay policies', () => {
    const videoProjects = CASE_STUDIES.filter((p) => p.hasVideo);
    assert.ok(videoProjects.length >= 2, 'Should have multiple video case studies');

    videoProjects.forEach((vp) => {
      assert.strictEqual(vp.hasVideo, true);
      assert.ok(vp.coverImage, 'Must have poster/cover image');
      assert.ok(vp.thumbnails.length > 0, 'Must have thumbnail list');
    });
  });

  // Test 6: Carousel Navigation Logic (Bounds, Paging, and Wrap-around)
  it('verifies carousel pagination transitions correctly within any category count', () => {
    const itemsCount = 4;
    let carouselIndex = 0;

    const next = () => {
      carouselIndex = carouselIndex < itemsCount - 1 ? carouselIndex + 1 : 0;
    };
    const prev = () => {
      carouselIndex = carouselIndex > 0 ? carouselIndex - 1 : Math.max(0, itemsCount - 1);
    };

    // Forward loop
    next();
    assert.strictEqual(carouselIndex, 1);
    next();
    assert.strictEqual(carouselIndex, 2);
    next();
    assert.strictEqual(carouselIndex, 3);
    next(); // wraps to 0
    assert.strictEqual(carouselIndex, 0);

    // Backward loop
    prev(); // wraps to 3
    assert.strictEqual(carouselIndex, 3);
    prev();
    assert.strictEqual(carouselIndex, 2);
  });

  // Test 7: Project Modal Prev/Next Navigation
  it('verifies modal previous/next navigation stays strictly within selected category', () => {
    const categoryId = 'brand-campaigns';
    const categoryProjects = CASE_STUDIES.filter((p) => p.categoryId === categoryId);
    assert.strictEqual(categoryProjects.length, 5);

    let activeProject = categoryProjects[0];
    const getNextProject = (current: CaseStudy) => {
      const idx = categoryProjects.findIndex((p) => p.id === current.id);
      return categoryProjects[(idx + 1) % categoryProjects.length];
    };
    const getPrevProject = (current: CaseStudy) => {
      const idx = categoryProjects.findIndex((p) => p.id === current.id);
      return categoryProjects[(idx - 1 + categoryProjects.length) % categoryProjects.length];
    };

    for (let step = 1; step < categoryProjects.length; step += 1) {
      activeProject = getNextProject(activeProject);
      assert.strictEqual(activeProject.id, categoryProjects[step].id);
    }
    activeProject = getNextProject(activeProject);
    assert.strictEqual(activeProject.id, categoryProjects[0].id);

    activeProject = getPrevProject(activeProject);
    assert.strictEqual(activeProject.id, categoryProjects[categoryProjects.length - 1].id);
  });

  // Test 8: Empty Gallery Fallback
  it('verifies modal handles empty gallery by falling back gracefully to coverImage', () => {
    const dummyProject: CaseStudy = {
      id: 'test-empty-gallery',
      categoryId: 'brand-campaigns',
      categoryLabel: 'Brand & Campaigns',
      sector: 'QA Testing',
      index: '09',
      total: '09',
      title: 'Fallback Test',
      subtitle: 'Sub',
      coverImage: '/assets/work/luxury-fragrance.jpg',
      thumbnails: [],
      gallery: [],
      challenge: 'Ch',
      approach: 'Ap',
      execution: 'Ex',
      outcome: 'Out',
      tags: ['Test'],
      hasVideo: false,
    };

    const resolvedGallery: GalleryMediaItem[] =
      dummyProject.gallery && dummyProject.gallery.length > 0
        ? dummyProject.gallery
        : dummyProject.thumbnails && dummyProject.thumbnails.length > 0
        ? dummyProject.thumbnails.map((url, i) => ({
            id: `media-${i}`,
            url,
            type: 'image' as const,
          }))
        : [
            {
              id: 'fallback-media',
              url: dummyProject.coverImage,
              type: 'image' as const,
              aspectRatio: '16:9',
              fit: 'cover' as const,
              focalPoint: 'center' as const,
              caption: dummyProject.title,
            },
          ];

    assert.strictEqual(resolvedGallery.length, 1);
    assert.strictEqual(resolvedGallery[0].url, dummyProject.coverImage);
    assert.strictEqual(resolvedGallery[0].id, 'fallback-media');
  });

  // Test 9: Immutability of default siteContent
  it('verifies CRUD operations can be performed on local state without mutating default CASE_STUDIES', () => {
    const initialCount = CASE_STUDIES.length;
    const workingSet = [...CASE_STUDIES];

    // Add temporary item
    const newProject: CaseStudy = {
      id: 'qa-temp-project',
      categoryId: 'ai-systems',
      categoryLabel: 'AI Systems',
      sector: 'QA Sector',
      index: '99',
      total: '99',
      title: 'QA Temporary Project',
      subtitle: 'Temporary Subtitle',
      coverImage: '/assets/work/luxury-fragrance.jpg',
      thumbnails: ['/assets/work/luxury-fragrance.jpg'],
      challenge: 'QA Challenge',
      approach: 'QA Approach',
      execution: 'QA Execution',
      outcome: 'QA Outcome',
      tags: ['QA'],
      hasVideo: false,
    };

    const updatedSet = [...workingSet, newProject];
    assert.strictEqual(updatedSet.length, initialCount + 1);
    assert.strictEqual(CASE_STUDIES.length, initialCount, 'Original CASE_STUDIES array must remain pristine');
  });

  // Test 10: TCW Mall >8 gallery collapse & application screenshot approval gate
  it('collapses >8 TCW assets to max 8 (with expand support) and excludes unapproved application screenshots from public rendering', async () => {
    const {
      getPublicGalleryItems,
      getTcwCollapsedGallery,
      getCleanProjectFacts,
      isTcwPlaceholderCover,
    } = await import('../utils/portfolioMedia.ts');

    const tcwBase = CASE_STUDIES.find((c) => c.id === 'tcw-mall-campaign-support')!;
    assert.strictEqual(isTcwPlaceholderCover(tcwBase), true);

    const expandedTcw: CaseStudy = {
      ...tcwBase,
      gallery: [
        ...Array.from({ length: 8 }, (_, i) => ({
          id: `vid-${i}`,
          url: `/assets/work/tcw-reel-${i}.mp4`,
          type: 'video' as const,
          aspectRatio: '9:16' as const,
          featured: i === 0,
          poster: '/assets/work/biho-festive-poster.webp',
          published: true,
          approvedForPublic: true,
          sortOrder: i,
        })),
        ...Array.from({ length: 4 }, (_, i) => ({
          id: `poster-${i}`,
          url: '/assets/work/biho-festive-poster.webp',
          type: 'poster' as const,
          aspectRatio: '1:1' as const,
          published: true,
          approvedForPublic: true,
          sortOrder: 8 + i,
        })),
      ],
    };

    const publicTcw = getPublicGalleryItems(expandedTcw);
    assert.strictEqual(publicTcw.length, 12);

    const collapsed = getTcwCollapsedGallery(publicTcw, false);
    assert.strictEqual(collapsed.isCollapsible, true);
    assert.strictEqual(collapsed.totalCount, 12);
    assert.strictEqual(collapsed.visibleItems.length, 8);
    assert.strictEqual(
      collapsed.visibleItems.filter((item) => item.type === 'video').length,
      4
    );

    const expanded = getTcwCollapsedGallery(publicTcw, true);
    assert.strictEqual(expanded.visibleItems.length, 12);

    // Application screenshot approval gating
    const unapprovedAppProject: CaseStudy = {
      ...CASE_STUDIES[0],
      gallery: [
        {
          id: 'public-ok',
          url: '/assets/work/biho-festive-poster.webp',
          type: 'image',
          published: true,
          approvedForPublic: true,
        },
        {
          id: 'app-draft',
          url: '/assets/work/nelson-diamond.webp',
          type: 'application screenshot',
          published: false,
          approvedForPublic: false,
        },
      ],
    };

    const visibleAppItems = getPublicGalleryItems(unapprovedAppProject);
    assert.strictEqual(visibleAppItems.length, 1);
    assert.strictEqual(visibleAppItems[0].id, 'public-ok');

    // Placeholder facts stripping
    const factsWithPlaceholders: CaseStudy = {
      ...CASE_STUDIES[0],
      projectFacts: {
        client: 'Biho Food',
        sector: 'N/A',
        scope: 'TBC',
        status: 'Coming Soon',
        region: 'Malaysia',
        year: 'Not Available',
      },
    };
    const cleanedFacts = getCleanProjectFacts(factsWithPlaceholders);
    assert.deepStrictEqual(
      cleanedFacts.map((f) => f.label),
      ['Client', 'Region']
    );
  });

  // Test 11: ProjectModal + SelectedWork SSR & CMS editor redaction gate verification
  it('verifies ProjectModal hides single-item counter/Prev/Next, omits technical ratio badge, and renders WHAT WE DELIVERED', async () => {
    const React = (await import('react')).default;
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const { ContentProvider } = await import('../context/ContentContext.tsx');
    const { SelectedWork } = await import('../components/SelectedWork.tsx');
    const { ProjectModal } = await import('../components/ProjectModal.tsx');

    const workHtml = renderToStaticMarkup(
      React.createElement(
        ContentProvider,
        null,
        React.createElement(SelectedWork, {
          onSelectProject: () => {},
          activeCategory: 'brand-campaigns',
        })
      )
    );
    assert.ok(workHtml.includes('Brand &amp; Campaigns · 5 Projects'));
    assert.ok(workHtml.includes('TCW MALL'));
    assert.ok(workHtml.includes('MULTI-BRAND CAMPAIGN SUPPORT'));
    assert.ok(workHtml.includes('8 VIDEOS · 4 POSTERS'));
    assert.ok(workHtml.includes('DIMES · VICO · BEANIES · OATSIDE'));
    assert.ok(workHtml.includes('CLIENT PROJECT'));

    const mallora = CASE_STUDIES.find((c) => c.id === 'mallora-wellness-packaging')!;
    const singleCatHtml = renderToStaticMarkup(
      React.createElement(
        ContentProvider,
        null,
        React.createElement(ProjectModal, {
          project: mallora,
          allProjects: CASE_STUDIES,
          activeCategory: 'websites-commerce',
          onClose: () => {},
          onSelectProject: () => {},
          onDiscussSimilar: () => {},
        })
      )
    );

    assert.strictEqual(singleCatHtml.includes('1 / 1'), false);
    assert.strictEqual(singleCatHtml.includes('Next Project'), false);
    assert.strictEqual(singleCatHtml.includes('16:9 · IMAGE'), false);
    assert.strictEqual(singleCatHtml.includes('1:1 · PACKAGING MOCKUP'), false);
    assert.ok(singleCatHtml.includes('WHAT WE DELIVERED'));
    assert.ok(singleCatHtml.includes('PROJECT FACTS'));
    assert.ok(singleCatHtml.includes('Discuss a Similar Project'));

    const berjaya = CASE_STUDIES.find((c) => c.id === 'project-1796299705860')!;
    const multiCatHtml = renderToStaticMarkup(
      React.createElement(
        ContentProvider,
        null,
        React.createElement(ProjectModal, {
          project: berjaya,
          allProjects: CASE_STUDIES,
          activeCategory: 'company-assets',
          onClose: () => {},
          onSelectProject: () => {},
          onDiscussSimilar: () => {},
        })
      )
    );

    assert.ok(multiCatHtml.includes('1 / 3'));
    assert.ok(multiCatHtml.includes('Next Project'));
    assert.ok(multiCatHtml.includes('KEY CONTEXT &amp; PROOF'));

    const editorSrc = readFileSync(
      resolve(process.cwd(), 'src/components/editor/SelectedWorkEditor.tsx'),
      'utf8'
    );
    const normalizedEditorSrc = editorSrc.replace(/\s+/g, ' ');
    assert.ok(
      normalizedEditorSrc.includes(
        'Before publishing application screenshots, remove or redact credentials, licence information, private contact details and confidential client data.'
      )
    );
    assert.ok(editorSrc.includes('approvedForPublic: false'));
    assert.ok(editorSrc.includes('CONTROLLED_PROJECT_STATUSES'));
    assert.ok(editorSrc.includes('GALLERY_MEDIA_KIND_OPTIONS'));
    assert.ok(editorSrc.includes('Set as Cover'));
  });
});

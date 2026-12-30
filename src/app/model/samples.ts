/** Example documents offered in the Samples menu and the empty state. */

const productJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
        {
            '@type': 'Organization',
            '@id': 'https://www.example.com/#organization',
            name: 'Example Outdoor Co.',
            url: 'https://www.example.com/',
            logo: 'https://www.example.com/images/logo.png',
            sameAs: ['https://www.linkedin.com/company/example', 'https://www.instagram.com/example'],
        },
        {
            '@type': 'BreadcrumbList',
            itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.example.com/' },
                { '@type': 'ListItem', position: 2, name: 'Tents', item: 'https://www.example.com/tents/' },
                { '@type': 'ListItem', position: 3, name: 'Ridgeline 2-Person Tent' },
            ],
        },
        {
            '@type': 'Product',
            '@id': 'https://www.example.com/tents/ridgeline-2/#product',
            name: 'Ridgeline 2-Person Tent',
            sku: 'RL2-GRN',
            gtin13: '5012345678900',
            brand: { '@type': 'Brand', name: 'Example Outdoor Co.' },
            image: ['https://www.example.com/images/ridgeline-2-front.jpg', 'https://www.example.com/images/ridgeline-2-side.jpg'],
            description: 'A lightweight three-season tent that pitches in under five minutes.',
            offers: {
                '@type': 'Offer',
                url: 'https://www.example.com/tents/ridgeline-2/',
                price: '249.00',
                priceCurrency: 'GBP',
                availability: 'https://schema.org/InStock',
                priceValidUntil: '2026-12-31',
                seller: { '@id': 'https://www.example.com/#organization' },
            },
            aggregateRating: { '@type': 'AggregateRating', ratingValue: 4.6, reviewCount: 128 },
        },
    ],
};

const searchConsoleRows: [string, string, number, number, number, number][] = [
    ['json ld generator', 'https://www.example.com/tools/json-ld/', 412, 9120, 0.04517543859649123, 4.271929824561403],
    ['schema markup validator', 'https://www.example.com/tools/schema-validator/', 268, 7311, 0.03665709205307072, 6.034058268362741],
    ['product schema example', 'https://www.example.com/guides/product-schema/', 187, 2954, 0.06330399458361544, 3.10832769126608],
    ['breadcrumb schema', 'https://www.example.com/guides/breadcrumb-schema/', 96, 3402, 0.02821869488536155, 8.420341],
    ['faq schema deprecated', 'https://www.example.com/blog/faq-rich-results-changes/', 73, 1288, 0.056677018633540376, 5.512422360248447],
    ['json ld vs microdata', 'https://www.example.com/blog/json-ld-vs-microdata/', 41, 1903, 0.021544929059379925, 11.30425643720441],
    ['organization schema logo', 'https://www.example.com/guides/organization-schema/', 18, 655, 0.02748091603053435, 7.9],
    ['review snippet schema', 'https://www.example.com/guides/review-schema/', 0, 214, 0, 23.6],
];

const searchConsoleResponse = {
    rows: searchConsoleRows.map(([query, page, clicks, impressions, ctr, position]) => ({
        keys: [query, page],
        clicks,
        impressions,
        ctr,
        position,
    })),
    responseAggregationType: 'byPage',
};

const pageSourceSample = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>How to add product schema | Example Outdoor Co.</title>
  <link rel="canonical" href="https://www.example.com/guides/product-schema/">
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Article",
    "headline": "How to add product schema",
    "datePublished": "2026-03-04T09:00:00+00:00",
    "dateModified": "2026-09-18T14:30:00+00:00",
    "author": { "@type": "Person", "name": "Sam Rivera", "url": "https://www.example.com/authors/sam-rivera/" },
    "publisher": { "@id": "https://www.example.com/#organization" },
    "image": "https://www.example.com/images/product-schema-guide.jpg"
  }
  </script>
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://www.example.com/" },
      { "@type": "ListItem", "position": 2, "name": "Guides", "item": "https://www.example.com/guides/" },
      { "@type": "ListItem", "position": 3, "name": "Product schema" }
    ]
  }
  </script>
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    "name": "Example Outdoor Co.",
    "logo": "https://www.example.com/images/logo.png",
  }
  </script>
</head>
<body>
  <h1>How to add product schema</h1>
</body>
</html>
`;

export interface Sample {
    id: string;
    label: string;
    text: string;
}

export const SAMPLES: Sample[] = [
    { id: 'jsonld', label: 'JSON-LD for a product page', text: JSON.stringify(productJsonLd, null, 2) },
    { id: 'gsc', label: 'Search Console API response', text: JSON.stringify(searchConsoleResponse, null, 2) },
    { id: 'html', label: 'Page source with JSON-LD', text: pageSourceSample },
];

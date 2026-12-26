const fs = require('fs');
const path = require('path');

// Helper to parse env file manually
function parseEnv(envPath) {
  if (!fs.existsSync(envPath)) {
    return {};
  }
  const content = fs.readFileSync(envPath, 'utf8');
  const env = {};
  content.split('\n').forEach(line => {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (match) {
      let key = match[1];
      let value = match[2] || '';
      if (value.startsWith('"') && value.endsWith('"')) {
        value = value.substring(1, value.length - 1);
      } else if (value.startsWith("'") && value.endsWith("'")) {
        value = value.substring(1, value.length - 1);
      }
      env[key] = value.trim();
    }
  });
  return env;
}

function parseTextModifiers(text, modifiers = {}) {
  const results = [];
  let remaining = text;
  
  // Regex to match first occurrence of Link, Bold, or Italic
  const regex = /(\[(.*?)\]\((.*?)\)|\*\*(.*?)\*\*|\*(.*?)\*)/;
  
  let match = regex.exec(remaining);
  while (match) {
    const index = match.index;
    
    // Add preceding text with current modifiers
    if (index > 0) {
      results.push({
        type: 'text',
        text: remaining.substring(0, index),
        ...modifiers
      });
    }
    
    if (match[2] !== undefined && match[3] !== undefined) {
      // Link: [Text](url)
      results.push({
        type: 'link',
        url: match[3],
        children: parseTextModifiers(match[2], modifiers)
      });
    } else if (match[4] !== undefined) {
      // Bold: **text**
      results.push(...parseTextModifiers(match[4], { ...modifiers, bold: true }));
    } else if (match[5] !== undefined) {
      // Italic: *text*
      results.push(...parseTextModifiers(match[5], { ...modifiers, italic: true }));
    }
    
    remaining = remaining.substring(index + match[0].length);
    match = regex.exec(remaining);
  }
  
  if (remaining.length > 0) {
    results.push({
      type: 'text',
      text: remaining,
      ...modifiers
    });
  }
  
  return results;
}

// Function to parse a line of text into Strapi inline formatting blocks
function parseInline(text) {
  const cleanText = text.replace(/\r/g, '');
  if (!cleanText) {
    return [{ type: 'text', text: '' }];
  }
  return parseTextModifiers(cleanText);
}

// Function to parse the whole markdown body into Strapi Blocks JSON
function parseMarkdownToBlocks(mdBody) {
  const lines = mdBody.split('\n');
  const blocks = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Handle horizontal rules
    if (line === '---') {
      blocks.push({
        type: 'paragraph',
        children: [{ type: 'text', text: '' }]
      });
      continue;
    }

    // Handle headings: #, ##, ###, ####, #####, ######
    const headingMatch = line.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2];
      blocks.push({
        type: 'heading',
        level: level,
        children: parseInline(headingText)
      });
      continue;
    }

    // Handle list items: - item or * item
    const listMatch = line.match(/^[-*]\s+(.*)$/);
    if (listMatch) {
      const itemText = listMatch[1];
      blocks.push({
        type: 'list',
        format: 'unordered',
        children: [
          {
            type: 'list-item',
            children: parseInline(itemText)
          }
        ]
      });
      continue;
    }

    // Empty lines represent paragraph separators
    if (line === '') {
      blocks.push({
        type: 'paragraph',
        children: [{ type: 'text', text: '' }]
      });
      continue;
    }

    // Standard paragraph
    blocks.push({
      type: 'paragraph',
      children: parseInline(line)
    });
  }

  return blocks;
}

async function run() {
  const projectDir = path.resolve(__dirname, '..');
  const env = parseEnv(path.join(projectDir, '.env.local'));

  const apiUrl = env.NEXT_PUBLIC_STRAPI_URL || 'http://localhost:1337';
  const apiToken = env.STRAPI_API_TOKEN;

  if (!apiToken) {
    console.error('Error: STRAPI_API_TOKEN not found in .env.local');
    process.exit(1);
  }

  const targetArg = process.argv.slice(2).find(arg => !arg.startsWith('--'));
  const mdFileName = targetArg || 'what-tool-is-this-identification-guide.md';
  const mdPath = path.isAbsolute(mdFileName) ? mdFileName : path.join(projectDir, mdFileName);

  if (!fs.existsSync(mdPath)) {
    console.error(`Error: Markdown file not found at ${mdPath}`);
    process.exit(1);
  }

  console.log(`Reading markdown file from ${mdPath}...`);
  const mdContent = fs.readFileSync(mdPath, 'utf8');
  const lines = mdContent.split('\n');

  // Parse Title from line 1: "# Title"
  let title = '';
  if (lines[0] && lines[0].startsWith('# ')) {
    title = lines[0].substring(2).trim();
  } else {
    title = path.basename(mdPath, '.md');
  }

  // Parse content starting from line 7 onwards (after metadata lines)
  const bodyContent = lines.slice(6).join('\n').trim();
  console.log('Parsing markdown body to Strapi Blocks JSON...');
  const blocksContent = parseMarkdownToBlocks(bodyContent);

  const fileSlug = path.basename(mdPath, '.md');

  const metadataMap = {
    'what-tool-is-this-identification-guide': {
      slug: 'what-tool-is-this-identification-guide',
      excerpt: 'Struggling to identify an unknown or mystery tool? Learn the 5 most reliable ways to identify any tool instantly, from maker\'s marks to AI-powered computer vision.',
      date: '2026-06-12',
      author: 'ToolScan Team',
      keywords: ['tool identification', 'identify tools', 'mystery tools', 'ToolScan app', 'workshop safety'],
      relatedPostIds: ['8', '9', '1']
    },
    'how-to-identify-mystery-tools-estate-sales': {
      slug: 'how-to-identify-mystery-tools-estate-sales',
      excerpt: 'Stumbled upon an unknown tool in a garage or estate sale? Follow this practical forensic guide to classify mystery hand tools by trade, marks, and mechanics—or identify them instantly with ToolScan.',
      date: '2026-11-06',
      author: 'Isuru',
      keywords: ['identify mystery tools', 'unknown tools in garage', 'estate sale tools', 'tool identification', 'vintage tool value'],
      relatedPostIds: ['6', '1', '9']
    },
    'unusual-hand-tools-and-their-uses': {
      slug: 'unusual-hand-tools-and-their-uses',
      excerpt: 'Explore 8 of the strangest specialty hand tools ever forged, from basin wrenches to Cleco aviation pliers. Learn what they do and why human craftsmanship engineered them.',
      date: '2026-11-06',
      author: 'Isuru',
      keywords: ['weird tools and their uses', 'unusual hand tools', 'specialty hand tools', 'ToolScan app', 'vintage craftsmanship'],
      relatedPostIds: ['6', '8', '1']
    },
    'types-of-pliers-identification-guide': {
      slug: 'types-of-pliers-identification-guide',
      excerpt: 'Confused between linesman, slip-joint, or tongue-and-groove pliers? Discover the 12 essential types of pliers, their mechanical anatomy, and when to use each one.',
      date: '2026-11-06',
      author: 'Isuru',
      keywords: ['types of pliers', 'plier identification guide', 'pliers guide', 'hand tool identification', 'ToolScan app'],
      relatedPostIds: ['3', '6', '11']
    },
    'complete-guide-to-wrench-types': {
      slug: 'complete-guide-to-wrench-types',
      excerpt: 'Master every wrench profile from combination spanners to ratcheting sockets, Torx keys, and flare nut wrenches. Learn sizing standards and avoid rounded bolt heads.',
      date: '2026-11-06',
      author: 'Isuru',
      keywords: ['types of wrenches guide', 'wrench sizes and types', 'socket sizes', 'Torx wrenches', 'ToolScan app'],
      relatedPostIds: ['7', '3', '10']
    },
    'essential-plumbing-tools-for-homeowners': {
      slug: 'essential-plumbing-tools-for-homeowners',
      excerpt: 'Stop calling expensive emergency plumbers for basic leaks. Discover the 8 essential plumbing tools every homeowner needs for sink, pipe, and P-trap repairs.',
      date: '2026-11-06',
      author: 'Isuru',
      keywords: ['basic plumbing tools', 'tools for sink repair', 'plumbing tools guide', 'basin wrench', 'ToolScan app'],
      relatedPostIds: ['3', '11', '10']
    },
    'electrical-hand-tools-safety-guide': {
      slug: 'electrical-hand-tools-safety-guide',
      excerpt: 'Master essential electrical hand tools and safety precautions. Learn what 1,000V insulated ratings mean and how to safely strip, cut, and test wiring.',
      date: '2026-11-06',
      author: 'Isuru',
      keywords: ['basic electrical hand tools', 'insulated tools for beginners', 'electrical safety tools', 'wire strippers', 'ToolScan app'],
      relatedPostIds: ['4', '10', '3']
    },
    'beginner-woodworking-tools-guide': {
      slug: 'beginner-woodworking-tools-guide',
      excerpt: 'Skip the expensive stationary machinery. Discover the essential hand planes, marking gauges, chisels, and pull saws you need to build fine furniture and carpentry projects.',
      date: '2026-11-06',
      author: 'Isuru',
      keywords: ['woodworking tools for beginners', 'essential carpentry tools', 'hand plane setup', 'Ryoba saw', 'ToolScan app'],
      relatedPostIds: ['5', '1', '3']
    },
    'automotive-specialty-tools-guide': {
      slug: 'automotive-specialty-tools-guide',
      excerpt: 'Upgrade your mechanical game beyond standard sockets. Discover the 10 automotive specialty tools professional technicians use for engine, brake, and suspension repair.',
      date: '2026-11-06',
      author: 'Isuru',
      keywords: ['automotive specialty tools', 'car mechanic tools list', 'OBD scanner', 'spark plug socket', 'ToolScan app'],
      relatedPostIds: ['7', '11', '10']
    },
    'impact-driver-vs-cordless-drill': {
      slug: 'impact-driver-vs-cordless-drill',
      excerpt: 'Confused between an impact driver and a cordless drill? Learn the mechanical differences between rotational hammer strikes and continuous torque, and when to use each one.',
      date: '2026-11-06',
      author: 'Isuru',
      keywords: ['impact driver vs drill', 'when to use an impact driver', 'cordless drill guide', 'power tool comparison', 'ToolScan app'],
      relatedPostIds: ['3', '11', '4']
    },
    'japanese-pull-saws-vs-western-push-saws': {
      slug: 'japanese-pull-saws-vs-western-push-saws',
      excerpt: 'Discover why Japanese pull saws cut faster, cleaner, and with less physical effort than Western push saws. Learn about Ryoba, Dozuki, and Kataba blade geometries.',
      date: '2026-11-06',
      author: 'Isuru',
      keywords: ['japanese pull saw vs western saw', 'ryoba saw guide', 'dozuki saw', 'hand saw comparison', 'ToolScan app'],
      relatedPostIds: ['14', '1', '5']
    },
    'channel-locks-vs-pipe-wrench': {
      slug: 'channel-locks-vs-pipe-wrench',
      excerpt: 'Avoid crushed brass and rounded pipe fittings. Compare tongue-and-groove pliers with heavy-duty pipe wrenches, their tooth mechanics, and when to use each one.',
      date: '2026-11-06',
      author: 'Isuru',
      keywords: ['channel locks vs pipe wrench', 'tongue and groove pliers', 'pipe wrench guide', 'plumbing tools', 'ToolScan app'],
      relatedPostIds: ['12', '11', '10']
    },
    'cold-chisel-vs-wood-chisel-differences': {
      slug: 'cold-chisel-vs-wood-chisel-differences',
      excerpt: 'Avoid shattered blades and flying steel shards. Learn the vital metallurgy, bevel angles, and hammer requirements separating cold chisels from wood chisels.',
      date: '2026-11-06',
      author: 'Isuru',
      keywords: ['cold chisel vs wood chisel', 'metal cutting chisel', 'chisel sharpening', 'workshop safety', 'ToolScan app'],
      relatedPostIds: ['4', '14', '8']
    },
    'machinist-precision-measuring-tools-guide': {
      slug: 'machinist-precision-measuring-tools-guide',
      excerpt: 'Master dimensional metrology. Compare calipers, micrometers, and dial test indicators, explore Abbe’s Principle, and learn how to measure down to 0.0001 inches accurately.',
      date: '2026-11-15',
      author: 'Isuru',
      keywords: ['precision measuring tools', 'caliper vs micrometer', 'machinist tools guide', 'dial indicator', 'ToolScan app'],
      relatedPostIds: ['5', '1', '11', '21']
    },
    'screwdriver-drive-types-torx-robertson-posidriv-guide': {
      slug: 'screwdriver-drive-types-torx-robertson-posidriv-guide',
      excerpt: 'Identify every common fastener drive: Phillips, Pozidriv, Robertson, Torx, Torx Plus and more. Compare standards, sizes, cam-out resistance and bit steel hardness to stop stripping screws.',
      date: '2026-11-16',
      author: 'Isuru',
      keywords: ['fastener drive types', 'torx vs phillips', 'robertson vs phillips', 'pozidriv vs phillips', 'screw head identification', 'ToolScan app'],
      relatedPostIds: ['11', '10', '20', '22']
    },
    'torque-wrench-types-click-digital-beam-dial-guide': {
      slug: 'torque-wrench-types-click-digital-beam-dial-guide',
      excerpt: 'Identify every torque wrench type: click, digital, split-beam and dial. Compare ISO 6789 accuracy, Cr-V steel hardness, calibration intervals and correct use to tighten fasteners precisely.',
      date: '2026-11-19',
      author: 'Isuru',
      keywords: ['torque wrench types','click vs digital torque wrench','torque wrench calibration','ISO 6789','how to use a torque wrench','ToolScan app'],
      relatedPostIds: ['11', '20', '21', '23']
    },
    'sheet-metal-aviation-hand-tools-guide': {
      slug: 'sheet-metal-aviation-hand-tools-guide',
      excerpt: 'Identify Cleco pliers, hand seamers and aviation snips. Compare snip color codes, Cr-Mo-V blade hardness (HRC 58-62), gauge capacity and Cleco sizes for clean sheet metal and aircraft work.',
      date: '2026-11-22',
      author: 'Isuru',
      keywords: ['sheet metal hand tools','aviation snips color code','cleco pliers','hand seamer uses','aviation snips vs tin snips','ToolScan app'],
      relatedPostIds: ['10', '20', '22']
    },
    'masonry-tiling-hand-tools-trowels-floats-guide': {
      slug: 'masonry-tiling-hand-tools-trowels-floats-guide',
      excerpt: 'Identify brick, pointing, margin and notched trowels and grout floats. Compare notch sizes by tile size, spring-steel blade hardness (HRC 45-52), ANSI A108/A118 standards and ASTM C270 mortar types.',
      date: '2026-11-25',
      author: 'Isuru',
      keywords: ['masonry hand tools','notched trowel size guide','margin trowel vs pointing trowel','grout float types','tiling tools identification','ToolScan app'],
      relatedPostIds: ['10', '20', '23']
    },
    'welding-hand-tools-ppe-safety-checklist': {
      slug: 'welding-hand-tools-ppe-safety-checklist',
      excerpt: 'Identify welding hand tools and PPE: chipping hammers (HRC 50-56), MIG pliers, clamps, magnets and fillet gauges. Includes lens shade charts, ANSI Z87.1, EN 379, EN ISO 11611 standards and an NFPA 51B pre-weld checklist.',
      date: '2026-12-03',
      author: 'Isuru',
      keywords: ['welding hand tools','chipping hammer uses','MIG pliers','welding PPE checklist','welding helmet shade guide','welding tools identification','ToolScan app'],
      relatedPostIds: ['10', '20', '23', '24']
    },
    'files-rasps-types-cuts-identification-guide': {
      slug: 'files-rasps-types-cuts-identification-guide',
      excerpt: 'Identify files and rasps by length, cut grade (bastard, second-cut, smooth), tooth pattern and profile. Includes TPI chart, HRC 62-67 metallurgy, DIN 7261 / ISO 234 standards and care tips.',
      date: '2026-12-04',
      author: 'Isuru',
      keywords: ['file types', 'bastard vs second cut file', 'rasp vs file', 'single cut vs double cut file', 'how to identify files', 'needle files', 'ToolScan app'],
      relatedPostIds: ['10', '14', '20', '23']
    },
    'drill-bits-types-identification-guide': {
      slug: 'drill-bits-types-identification-guide',
      excerpt: 'Identify every drill bit type by tip geometry, flute angle, shank profile, and steel alloy. Compare 118° vs. 135° split-point twist bits, brad-point, Forstner, step, and SDS masonry bits with HRC hardness and DIN 338 / ANSI B94.11M specs.',
      date: '2026-12-04',
      author: 'Isuru',
      keywords: ['drill bit types', 'how to identify drill bits', '118 vs 135 degree drill bit', 'forstner vs brad point bit', 'HSS vs cobalt drill bits', 'SDS plus vs SDS max', 'ToolScan app'],
      relatedPostIds: ['16', '20', '23', '26']
    },
    'hand-saw-teeth-tpi-rip-crosscut-guide': {
      slug: 'hand-saw-teeth-tpi-rip-crosscut-guide',
      excerpt: 'Identify any hand saw by TPI, tooth geometry, rake and fleam angles, and kerf. Compare rip vs. crosscut teeth, Western vs. Japanese saws, and hardpoint vs. high-carbon plates with HRC hardness and ANSI/DIN specs.',
      date: '2026-12-07',
      author: 'Isuru',
      keywords: ['hand saw TPI','rip vs crosscut saw','saw teeth identification','how to identify a hand saw','teeth per inch saw guide','hardpoint vs filed saw teeth','ToolScan app'],
      relatedPostIds: ['14', '17', '20', '26', '27']
    },
    'hammer-types-claw-ball-peen-dead-blow-identification-guide': {
      slug: 'hammer-types-claw-ball-peen-dead-blow-identification-guide',
      excerpt: 'Identify any hammer by face, peen, head weight, and handle. Compare claw, ball-peen, cross-peen, dead blow, and sledge hammers with HRC hardness, weights, and ASME/DIN standards.',
      date: '2026-12-17',
      author: 'Isuru',
      keywords: ['types of hammers','claw vs ball-peen hammer','dead blow hammer uses','how to identify a hammer','hammer head weight guide','sledgehammer vs club hammer','ToolScan app'],
      relatedPostIds: ['10', '11', '20', '22', '23', '27']
    },
    'pry-bars-wrecking-bars-wonder-bar-cats-paw-identification-guide': {
      slug: 'pry-bars-wrecking-bars-wonder-bar-cats-paw-identification-guide',
      excerpt: 'Identify any pry bar by length, bend, tip thickness, and claw shape. Compare flat, wrecking, Wonder Bar, cat\'s paw, and aligning bars, with steel grades, HRC hardness, and safety tips.',
      date: '2026-12-26',
      author: 'Isuru',
      keywords: ['types of pry bars', 'wrecking bar vs flat bar', 'what is a Wonder Bar', 'cat\'s paw nail puller', 'how to identify a pry bar', 'pry bar hardness HRC', 'ToolScan app'],
      relatedPostIds: ['10', '20', '29', '30']
    },
    'layout-squares-combination-speed-framing-try-square-guide': {
      slug: 'layout-squares-combination-speed-framing-try-square-guide',
      excerpt: 'Identify any layout square by shape, blade length, scales, and accuracy. Compare combination, speed, framing, try, and engineer\'s squares, with DIN 875 grades and a simple flip test.',
      date: '2026-12-22',
      author: 'Isuru',
      keywords: ['types of squares', 'combination square vs speed square', 'framing square uses', 'try square vs engineer\'s square', 'how to check a square for accuracy', 'how to identify a square tool', 'ToolScan app'],
      relatedPostIds: ['14', '20', '28', '30', '30']
    },
    'clamp-types-c-clamp-bar-pipe-spring-identification-guide': {
      slug: 'clamp-types-c-clamp-bar-pipe-spring-identification-guide',
      excerpt: 'Identify any clamp by frame, jaw capacity, throat depth, and clamping force. Compare C-clamps, F-clamps, pipe, spring, parallel-jaw, and locking clamps with force ratings and materials.',
      date: '2026-12-19',
      author: 'Isuru',
      keywords: ['types of clamps','C-clamp vs bar clamp','parallel jaw clamp vs pipe clamp','how to identify a clamp','clamping pressure for wood glue','best clamps for woodworking','ToolScan app'],
      relatedPostIds: ['10', '14', '20', '23', '25', '29']
    }
  };

  const meta = metadataMap[fileSlug] || {
    slug: fileSlug,
    excerpt: `A comprehensive guide on ${title}`,
    date: new Date().toISOString().split('T')[0],
    author: 'Isuru',
    keywords: ['tool identification', 'ToolScan app'],
    relatedPostIds: ['6', '1']
  };

  // Construct payload structure for Strapi
  const payload = {
    data: {
      title,
      slug: meta.slug,
      excerpt: meta.excerpt,
      content: blocksContent, // Sending blocks JSON array instead of markdown string
      date: meta.date,
      author: meta.author,
      keywords: meta.keywords,
      relatedPostIds: meta.relatedPostIds,
      publishedAt: new Date().toISOString()
    }
  };

  // Check for dry-run CLI argument
  const isDryRun = process.argv.includes('--dry-run');
  if (isDryRun) {
    console.log('\n--- [DRY RUN] Parsed Payload ---');
    console.log(JSON.stringify(payload, null, 2));
    console.log('--------------------------------\n');
    console.log('Dry run completed. Parsed successfully.');
    return;
  }

  // 1. Query and delete the old duplicate/broken post if it exists
  const queryUrl = `${apiUrl}/api/blog-posts?filters[slug][$eq]=${slug}`;
  console.log(`Querying existing post to delete at: ${queryUrl}`);
  try {
    const queryRes = await fetch(queryUrl, {
      headers: {
        'Authorization': `Bearer ${apiToken}`
      }
    });
    if (queryRes.ok) {
      const queryData = await queryRes.json();
      if (queryData.data && queryData.data.length > 0) {
        for (const existingPost of queryData.data) {
          const deleteIdentifier = existingPost.documentId || existingPost.id;
          const deleteUrl = `${apiUrl}/api/blog-posts/${deleteIdentifier}`;
          console.log(`Deleting existing post (${deleteIdentifier}) at: ${deleteUrl}`);
          const delRes = await fetch(deleteUrl, {
            method: 'DELETE',
            headers: {
              'Authorization': `Bearer ${apiToken}`
            }
          });
          console.log(`Delete Status: ${delRes.status} ${delRes.statusText}`);
        }
      } else {
        console.log('No existing post found with this slug. Skipping deletion.');
      }
    } else {
      console.warn('Warning: Failed to query existing posts.', queryRes.statusText);
    }
  } catch (err) {
    console.warn('Warning: Error checking/deleting existing posts:', err.message);
  }

  // 2. Upload the new post
  console.log(`Sending new post to Strapi: ${apiUrl}/api/blog-posts`);
  console.log(`Title: "${title}"`);
  console.log(`Slug: "${slug}"`);

  try {
    const res = await fetch(`${apiUrl}/api/blog-posts`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    console.log(`Status: ${res.status} ${res.statusText}`);

    if (res.ok) {
      console.log('Success! Blog post uploaded and published successfully in Strapi CMS.');
      console.log('Response details:', JSON.stringify(data, null, 2));
    } else {
      console.error('Error response from Strapi:', JSON.stringify(data, null, 2));
      process.exit(1);
    }
  } catch (err) {
    console.error('Network or fetch error:', err);
    process.exit(1);
  }
}

run();

const { readFile } = require('node:fs/promises');
const path = require('path');
const { optimize } = require('../../lib/svgo.js');

const createDocument = (entities, content) => {
  const declarations = Object.entries(entities)
    .map(([name, value]) => `<!ENTITY ${name} "${value}">`)
    .join('\n');
  return `<?xml version="1.0"?>
<!DOCTYPE svg [
${declarations}
]>
<svg xmlns="http://www.w3.org/2000/svg"><text>${content}</text></svg>`;
};

const createLolz = (depth, reference) => {
  const entities = { lol: 'lol' };
  for (let level = 1; level <= depth; level += 1) {
    const previous = level === 1 ? 'lol' : `lol${level - 1}`;
    entities[`lol${level}`] = reference(previous).repeat(10);
  }
  return entities;
};

describe('svgo', () => {
  it('should throw on excessive expansion depth', async () => {
    const original = await readFile(
      path.join(__dirname, 'billion-laughs.svg'),
      'utf-8',
    );

    expect(() => {
      optimize(original);
    }).toThrow('Parsed entity depth exceeds max entity depth');
  });

  it('should throw on excessive expansion count', async () => {
    const original = await readFile(
      path.join(__dirname, 'billion-laughs-flat.svg'),
      'utf-8',
    );

    expect(() => {
      optimize(original);
    }).toThrow('Parsed entity count exceeds max entity count');
  });

  it('should expand nested entities within the limits', () => {
    const entities = {
      lol: 'lol',
      lol1: '&lol;&lol;',
      lol2: '&lol1;&lol1;',
      lol3: '&lol2;&lol2;',
    };
    // 15 expansions for &lol3; and 497 for &lol;
    const original = createDocument(entities, '&lol3;' + '&lol;'.repeat(497));
    const result = optimize(original, { plugins: [] });
    expect(result.data).toContain(`<text>${'lol'.repeat(505)}</text>`);

    expect(() => {
      optimize(createDocument(entities, '&lol3;' + '&lol;'.repeat(498)), {
        plugins: [],
      });
    }).toThrow('Parsed entity count exceeds max entity count');
  });

  it('should throw on recursive entities', () => {
    expect(() => {
      optimize(createDocument({ a: 'a&b;', b: 'b&a;' }, '&a;'));
    }).toThrow('Parsed entity depth exceeds max entity depth');

    expect(() => {
      optimize(createDocument({ self: '&self;' }, '&self;'));
    }).toThrow('Parsed entity depth exceeds max entity depth');
  });

  it('should throw on deep entities referenced in another case', () => {
    const entities = createLolz(9, (name) => `&${name.toUpperCase()};`);

    expect(() => {
      optimize(createDocument(entities, '&LOL9;'));
    }).toThrow('Parsed entity depth exceeds max entity depth');
  });

  it('should throw on entity references built while parsing', () => {
    expect(() => {
      optimize(
        createDocument(
          createLolz(9, (name) => `&#38;${name};`),
          '&lol9;',
        ),
      );
    }).toThrow('Parsed entity count exceeds max entity count');

    expect(() => {
      optimize(
        createDocument(
          createLolz(9, (name) => `&${name};`),
          '&#38;lol9;',
        ),
      );
    }).toThrow('Parsed entity depth exceeds max entity depth');

    expect(() => {
      optimize(
        createDocument(
          { ...createLolz(9, (name) => `&${name};`), piece: '&lo' },
          '&piece;l9;',
        ),
      );
    }).toThrow('Parsed entity depth exceeds max entity depth');
  });
});

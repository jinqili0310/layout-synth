/** Block and page ids (SPEC 2.4: `^[A-Za-z0-9_-]{1,64}$`), unique within a browser. */
let counter = 0;

export function newId(prefix: string): string {
  counter = (counter + 1) % 1679616;
  const time = Date.now().toString(36);
  const random = Math.floor(Math.random() * 1679616).toString(36);
  return `${prefix}${time}${counter.toString(36)}${random}`;
}

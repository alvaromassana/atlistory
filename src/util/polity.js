// Border records whose name is in parentheses (or of kind "relation") are composites or relations:
// empires, unions, "nominally subject to". They are drawn as outlines and never listed as the ruler.
export const isGrouping = (record) => record?.k === 'relation' || /^\(.*\)$/.test(record?.n || '');

/** "(Commonwealth of Nations)" -> "Commonwealth of Nations" */
export const plainName = (name) => String(name || '').replace(/^\((.*)\)$/, '$1');

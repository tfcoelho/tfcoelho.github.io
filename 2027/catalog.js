export const CATEGORIES = ['Comida', 'Coisas'];
export const FOOD_TYPES = ['sobremesa', 'petisco', 'entrada', 'prato', 'outra comida'];

export const PEOPLE = [
  [4, 'Adri', 'gente/41-r.webp'],
  [5, 'Ba', 'gente/26-r.webp'],
  [7, 'Patrão', 'gente/7-r.webp'],
  [9, 'Megui', 'gente/45-r.webp'],
  [11, 'Boa', 'gente/28-r.webp'],
  [13, 'Bea', 'gente/53-r.webp'],
  [15, 'Teresa', 'gente/31-r.webp'],
  [17, 'Tio', 'gente/17-r.webp'],
  [19, 'Andreia', 'gente/34-r.webp']
].map(([face, name, image]) => ({ face, name, image }));

export const CATALOG = [
  ['comida-petiscos', 'Petiscos variados', 'Comida'],
  ['comida-entradas', 'Entradas', 'Comida'],
  ['comida-prato', 'Um prato', 'Comida'],
  ['comida-sobremesa', 'Sobremesa', 'Comida'],
  ['coisas-coluna', 'Coluna', 'Coisas'],
  ['coisas-projetor', 'Projetor', 'Coisas'],
  ['coisas-luzes', 'Luzes', 'Coisas'],
  ['coisas-jogos', 'Jogos', 'Coisas'],
  ['coisas-cadeiras', 'Cadeiras extra', 'Coisas'],
  ['coisas-extensao', 'Extensão elétrica', 'Coisas']
].map(([id, name, category]) => ({ id, name, category, fixed: true }));

export function foodType(name) {
  const normalized = name.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-PT');
  if (/sobremesa|bolo|doce|mousse|tarte|fruta/.test(normalized)) return 'sobremesa';
  if (/petisco/.test(normalized)) return 'petisco';
  if (/entrada|hummus|humus|pao|queijo|rissol|croquete|azeitona/.test(normalized)) return 'entrada';
  if (/prato|salada|quiche|arroz|massa/.test(normalized)) return 'prato';
  return 'outra comida';
}

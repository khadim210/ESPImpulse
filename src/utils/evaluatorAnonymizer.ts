// Anonymisation déterministe : un même identifiant d'évaluateur produit
// toujours le même libellé, sans révéler l'identité.
export const anonymizeEvaluator = (evaluatorId: string): string => {
  let hash = 0;
  for (let i = 0; i < evaluatorId.length; i++) {
    hash = (hash * 31 + evaluatorId.charCodeAt(i)) >>> 0;
  }
  const number = (hash % 900) + 100;
  return `Evaluateur Num-${number}`;
};

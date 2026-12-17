// Each value is the contribution of the listed amount, never a per-100 g rate.
export const ingredientContract='per-quantity-v1';
export const requiredMetrics=['kcal','proteinG','carbohydratesG','fatG'];
export const validNutrient=value=>Number.isFinite(value)&&value>=0&&value<=1000000;

export function ingredientIssues(meal) {
  const issues=[];
  const rows=meal?.ingredients;
  if(!Array.isArray(rows)||!rows.length)return meal?.externalMeal?[]:['ingredients'];
  const ids=new Set();
  for(const [i,row] of rows.entries()){
    if(!row?.ingredientId||ids.has(row.ingredientId))issues.push('ingredients['+i+'].ingredientId');
    ids.add(row?.ingredientId);
    if(!(Number.isFinite(row?.quantity)&&row.quantity>0))issues.push('ingredients['+i+'].quantity');
    for(const key of requiredMetrics){
      if(!validNutrient(row?.nutrition?.[key]))issues.push('ingredients['+i+'].nutrition.'+key);
    }
  }
  for(const key of requiredMetrics){
    if(!validNutrient(meal.nutrition?.[key])||!rows.every(r=>validNutrient(r?.nutrition?.[key])))continue;
    const total=rows.reduce((sum,row)=>sum+row.nutrition[key],0);
    // Allow display rounding, but never silently accept materially different totals.
    if(Math.abs(total-meal.nutrition[key])>(key==='kcal'?1:0.1)+1e-8)
      issues.push('nutrition.'+key+' ('+meal.nutrition[key]+' ≠ Σ '+Number(total.toFixed(5))+')');
  }
  return issues;
}

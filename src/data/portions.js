// Optional named portions keep the source ingredients per person.
export function portionsFor(meal) {
  if (!Array.isArray(meal.portions) || !meal.portions.length) return [];
  if (meal.portions.length > 32) throw Error('Too many portions');
  const names = new Set();
  return meal.portions.map(portion => {
    const name=portion?.alias;
    const factor=portion?.factor??1;
    if(typeof name!=='string' || !name.trim() || name.length>60 || names.has(name) ||
      !Number.isFinite(factor) || factor<=0 || factor>20) throw Error('Invalid portion');
    names.add(name);
    const amounts=portion.quantities??{};
    if(typeof amounts!=='object' || Array.isArray(amounts) ||
      Object.keys(amounts).some(id=>!meal.ingredients.some(row=>row.ingredientId===id))) throw Error('Unknown ingredient');
    const ingredients=meal.ingredients.map(({nutrition,...ingredient})=>{
      const quantity=Object.hasOwn(amounts,ingredient.ingredientId)
        ? amounts[ingredient.ingredientId] : ingredient.quantity*factor;
      if(!Number.isFinite(quantity)||quantity<0||quantity>20000000)throw Error('Invalid amount');
      return {...ingredient,quantity};
    });
    return {name,ingredients};
  });
}
export function cookingAmounts(meal,servings) {
  const people=portionsFor(meal);
  return meal.ingredients.map(({nutrition,...ingredient},i)=>({
    ...ingredient,quantity: people.length ? people.reduce((sum,p)=>sum+p.ingredients[i].quantity,0)
      :ingredient.quantity*servings
  }));
}

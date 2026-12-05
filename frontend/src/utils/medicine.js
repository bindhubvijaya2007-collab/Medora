/**
 * Deterministic, rule-based comparison helpers used by the demo service layer.
 * These are intentionally transparent: every result names the ingredient and the
 * evidence record it came from, and never upgrades "no match" to "safe".
 */

export const normalize = (value = '') => value.toString().trim().toLowerCase();

/** Ingredient classes used to surface cross-reactivity that needs review. */
export const INGREDIENT_CLASSES = {
  penicillin: {
    label: 'Penicillin class antibiotics',
    ingredients: ['penicillin', 'amoxicillin', 'ampicillin', 'clavulanate', 'piperacillin'],
    note: 'Amoxicillin and other penicillins share a beta-lactam structure. A recorded penicillin allergy is clinically relevant and requires professional assessment.',
  },
  nsaid: {
    label: 'NSAIDs',
    ingredients: ['ibuprofen', 'aspirin', 'diclofenac', 'naproxen', 'mefenamic acid'],
    note: 'NSAIDs can share gastrointestinal and hypersensitivity risks. A suspected reaction to one NSAID does not automatically apply to all, but review is advised.',
  },
  sulfonamide: {
    label: 'Sulfonamide antibiotics',
    ingredients: ['sulfamethoxazole', 'sulfasalazine', 'sulfadiazine'],
    note: 'Sulfonamide antibiotics share a structural class; cross-reactivity is possible and needs professional assessment.',
  },
  antihistamine: {
    label: 'Sedating antihistamines',
    ingredients: ['cetirizine', 'chlorpheniramine', 'diphenhydramine', 'loratadine'],
    note: 'Antihistamines can have additive sedative effects. This is a duplication and interaction concern rather than an allergy.',
  },
};

const classesForIngredient = (ingredient) =>
  Object.entries(INGREDIENT_CLASSES)
    .filter(([, group]) => group.ingredients.some((member) => normalize(member) === normalize(ingredient)))
    .map(([key]) => key);

/**
 * Compare a medicine against the patient's recorded allergies.
 * Categories: known_conflict | potential_review | no_match | insufficient
 */
export function checkAllergyAgainstMedicine(medicine, allergies = [], t) {
  if (!medicine) return null;
  const active = medicine.activeIngredients || [];
  const inactive = medicine.inactiveIngredients || [];

  if (active.length === 0) {
    return {
      category: 'insufficient',
      title: t('medicine.resultInsufficient'),
      body: t('medicine.resultInsufficientBody'),
      matches: [],
      crossReactivity: [],
    };
  }

  const matches = [];
  const crossReactivity = [];

  allergies.forEach((allergy) => {
    const allergen = normalize(allergy.allergen);
    const direct = active.find((ingredient) => {
      const target = normalize(ingredient);
      return target === allergen || allergen.includes(target) || target.includes(allergen);
    });
    if (direct) {
      matches.push({ allergy, ingredient: direct, confirmed: allergy.professionalConfirmed });
      return;
    }

    const inactiveMatch = inactive.find((item) => {
      const target = normalize(item);
      return target === allergen || allergen.includes(target);
    });
    if (inactiveMatch) {
      matches.push({ allergy, ingredient: inactiveMatch, confirmed: allergy.professionalConfirmed, inactive: true });
      return;
    }

    // Class-level cross reactivity, for both known and suspected allergies.
    const allergenClasses = classesForIngredient(allergen);
    allergenClasses.forEach((classKey) => {
      const group = INGREDIENT_CLASSES[classKey];
      const related = active.find((ingredient) =>
        group.ingredients.some((member) => normalize(member) === normalize(ingredient))
      );
      if (related) {
        // A confirmed, known allergy to a class member is itself a conflict.
        // Suspected or unconfirmed allergies stay in the review category.
        if (allergy.type === 'known' && allergy.professionalConfirmed) {
          matches.push({
            allergy,
            ingredient: related,
            confirmed: true,
            viaClass: group.label,
            classNote: group.note,
          });
        } else {
          crossReactivity.push({
            allergy,
            ingredient: related,
            className: group.label,
            note: group.note,
          });
        }
      }
    });
  });

  if (matches.length > 0) {
    return {
      category: 'known_conflict',
      title: t('medicine.resultKnownConflict'),
      body: t('medicine.resultKnownConflictBody'),
      matches,
      crossReactivity,
    };
  }

  if (crossReactivity.length > 0) {
    return {
      category: 'potential_review',
      title: t('medicine.resultPotentialReview'),
      body: t('medicine.resultPotentialBody'),
      matches: [],
      crossReactivity,
    };
  }

  return {
    category: 'no_match',
    title: t('medicine.resultNoMatch'),
    body: t('medicine.resultNoMatchBody'),
    matches: [],
    crossReactivity: [],
    checkedIngredients: active.length,
  };
}

/** Find interaction records covering any ingredient pair from two medicines. */
export function findInteractionForPair(first, second, interactions = []) {
  if (!first || !second) return [];
  const a = (first.activeIngredients || []).map(normalize);
  const b = (second.activeIngredients || []).map(normalize);

  return interactions.filter((record) => {
    const [x, y] = record.ingredients.map(normalize);
    return (a.includes(x) && b.includes(y)) || (a.includes(y) && b.includes(x));
  });
}

export const SEVERITY_ORDER = { major: 3, moderate: 2, minor: 1, unknown: 0 };

/** Evaluate all pairs in a medication selection. */
export function checkMedicineCombination(medicines = [], interactions = []) {
  const pairs = [];
  for (let i = 0; i < medicines.length; i += 1) {
    for (let j = i + 1; j < medicines.length; j += 1) {
      const found = findInteractionForPair(medicines[i], medicines[j], interactions);
      pairs.push({ first: medicines[i], second: medicines[j], interactions: found });
    }
  }

  const allFound = pairs.flatMap((pair) =>
    pair.interactions.map((interaction) => ({ ...interaction, pair }))
  );

  let overall = 'none';
  if (allFound.length === 0 && medicines.length >= 2) {
    overall = 'none';
  }
  if (allFound.some((item) => item.severity === 'major')) overall = 'serious';
  else if (allFound.length > 0) overall = 'potential';

  const withoutEvidence = pairs.filter(
    (pair) => pair.interactions.length === 0 && (!pair.first.activeIngredients?.length || !pair.second.activeIngredients?.length)
  );

  return { pairs, found: allFound, overall, withoutEvidence };
}

/** Compare two products for shared active ingredients. */
export function detectDuplication(first, second) {
  if (!first || !second) return null;
  const firstIngredients = first.activeIngredients || [];
  const secondIngredients = second.activeIngredients || [];
  if (firstIngredients.length === 0 || secondIngredients.length === 0) {
    return { category: 'insufficient', shared: [] };
  }
  const shared = firstIngredients.filter((ingredient) =>
    secondIngredients.some((other) => normalize(other) === normalize(ingredient))
  );
  if (shared.length === 0) return { category: 'none', shared: [] };
  const strengthsDiffer = first.strength !== second.strength;
  return { category: 'confirmed', shared, strengthsDiffer };
}

export const searchMedicines = (medicines, query) => {
  const q = normalize(query);
  if (!q) return [];
  return medicines.filter((medicine) => {
    const haystack = [
      medicine.name,
      medicine.brand,
      ...(medicine.activeIngredients || []),
      ...(medicine.inactiveIngredients || []),
      medicine.manufacturer,
    ]
      .filter(Boolean)
      .map(normalize)
      .join(' ');
    return haystack.includes(q);
  });
};

export const ingredientList = (medicine) =>
  [...(medicine.activeIngredients || []), ...(medicine.inactiveIngredients || [])].join(', ');

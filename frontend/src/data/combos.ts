import { catalogueAsset } from "@/lib/catalogue-image-src";
import type { ComboCollection } from "@/types/store";

// Verbatim combo collections, included products, quantities, sizes, upgrade options, and pricing
// from the Mindful Memories Photo Studio Pricing Catalogue PDF.
// Every photo-requiring product included in a combo has its own dedicated photo upload requirement.
export const COMBO_COLLECTIONS: ComboCollection[] = [
  {
    slug: "family-collection",
    name: "Family Collection",
    tagline: "Every Family Has a Story Worth Keeping Forever.",
    coverImg: catalogueAsset("family_memories_premium", "collection:family-collection"),
    options: [
      {
        id: "family-budget",
        tierLabel: "Budget Combo",
        comboTitle: "Family Mini",
        img: catalogueAsset("family_mini_budget", "family-budget"),
        includedItems: [
          { qty: "1 (One)", name: "Framed Family Portrait", size: "12 × 8" },
          { qty: "1 (One)", name: "Wall-Mounted 3-Page Calendar", size: "3 Pages" },
          { qty: "5 (Five)", name: "Polaroid Photos", size: "5 Photos" },
        ],
        price: NaN,
        priceSubtitle: "Budget Combo Price",
        photoRequirements: [
          {
            id: "frame-portrait",
            label: "Framed Family Portrait (12 × 8)",
            hint: "Upload 1 family portrait for your 12 × 8 Frame.",
            requiredCount: 1,
            kind: "frame",
          },
          {
            id: "calendar-pages",
            label: "Wall-Mounted 3-Page Calendar",
            hint: "Upload 3 photos for your 3-Page Wall Calendar.",
            requiredCount: 3,
            kind: "calendar",
          },
          {
            id: "polaroids",
            label: "Polaroid Photos",
            hint: "Upload 5 individual photos for your Polaroid package.",
            requiredCount: 5,
            kind: "polaroid",
          },
        ],
      },
      {
        id: "family-premium",
        tierLabel: "Premium Combo",
        comboTitle: "Family Memories",
        img: catalogueAsset("family_memories_premium", "family-premium"),
        includedItems: [
          { qty: "1 (One)", name: "Framed Family Portrait", size: "12 × 18" },
          { qty: "1 (One)", name: "100-Photo A4 Album", size: "A4 · 100 Photos" },
          { qty: "1 (One)", name: "Wall-Mounted 6-Page Calendar", size: "6 Pages" },
          { qty: "10 (Ten)", name: "Polaroid Photos", size: "10 Photos" },
        ],
        price: NaN,
        priceSubtitle: "Premium Combo Price",
        photoRequirements: [
          {
            id: "frame-portrait",
            label: "Framed Family Portrait (12 × 18)",
            hint: "Upload 1 hero family portrait for your 12 × 18 Frame.",
            requiredCount: 1,
            kind: "frame",
          },
          {
            id: "photo-album",
            label: "100-Photo A4 Album",
            hint: "100-Photo Album capacity — upload at least 1 cover/featured photo (or up to 100 photos).",
            requiredCount: 100,
            minRequiredCount: 1,
            kind: "album",
          },
          {
            id: "calendar-pages",
            label: "Wall-Mounted 6-Page Calendar",
            hint: "Upload 6 photos for your 6-Page Wall Calendar.",
            requiredCount: 6,
            kind: "calendar",
          },
          {
            id: "polaroids",
            label: "Polaroid Photos",
            hint: "Upload 10 individual photos for your Polaroid package.",
            requiredCount: 10,
            kind: "polaroid",
          },
        ],
      },
    ],
  },
  {
    slug: "dads-little-princess",
    name: "Dad's Little Princess",
    tagline: "For the Man Who Will Always Be Her First Hero.",
    coverImg: catalogueAsset("dads_love_budget", "collection:dads-little-princess"),
    options: [
      {
        id: "dads-budget",
        tierLabel: "Budget Combo",
        comboTitle: "Daddy's Love",
        img: catalogueAsset("dads_love_budget", "dads-budget"),
        includedItems: [
          { qty: "1 ×", name: "Framed Father-Daughter Portrait", size: "12 × 8" },
          { qty: "5 ×", name: "Polaroid Photos", size: "5 Photos" },
        ],
        price: NaN,
        priceSubtitle: "Budget Combo Price",
        photoRequirements: [
          {
            id: "frame-portrait",
            label: "Framed Father-Daughter Portrait (12 × 8)",
            hint: "Upload 1 Father-Daughter Portrait for your 12 × 8 Frame.",
            requiredCount: 1,
            kind: "frame",
          },
          {
            id: "polaroids",
            label: "Polaroid Photos",
            hint: "Upload 5 photos for Polaroids (total 6 photos with the framed portrait).",
            requiredCount: 5,
            kind: "polaroid",
          },
        ],
      },
      {
        id: "dads-premium",
        tierLabel: "Premium Combo",
        comboTitle: "Dad's Little Princess",
        img: catalogueAsset("dads_princess_premium", "dads-premium"),
        includedItems: [
          { qty: "1 ×", name: "Hero Photo Frame", size: "12 × 18" },
          { qty: "6 ×", name: "Polaroid Photos", size: "6 Photos" },
          { qty: "1 ×", name: "5 × 7 – 36 Photo Journey Book", size: "5 × 7 · 36 Photos" },
        ],
        price: NaN,
        priceSubtitle: "Premium Combo Price",
        photoRequirements: [
          {
            id: "frame-portrait",
            label: "Hero Photo Frame (12 × 18)",
            hint: "Upload 1 portrait photo for your 12 × 18 Hero Frame.",
            requiredCount: 1,
            kind: "frame",
          },
          {
            id: "polaroids",
            label: "Polaroid Photos",
            hint: "Upload 6 photos for your Polaroid prints.",
            requiredCount: 6,
            kind: "polaroid",
          },
          {
            id: "journey-book",
            label: "5 × 7 – 36 Photo Journey Book",
            hint: "Upload at least 1 story/cover photo for your Journey Book (up to 36 photos).",
            requiredCount: 36,
            minRequiredCount: 1,
            kind: "journal",
          },
        ],
      },
    ],
  },
  {
    slug: "moms-little-prince",
    name: "Mom's Little Prince",
    tagline: "Her Love Is the First Gift. Give Her Memories That Last Forever.",
    coverImg: catalogueAsset("moms_champ_budget", "collection:moms-little-prince"),
    options: [
      {
        id: "moms-budget",
        tierLabel: "Budget Combo",
        comboTitle: "Mom's Little Champ",
        img: catalogueAsset("moms_champ_budget", "moms-budget"),
        includedItems: [
          { qty: "One", name: "Framed Mother-Son Portrait", size: "12 × 8" },
          { qty: "5", name: "Polaroid Photos", size: "5 Photos" },
        ],
        price: NaN,
        priceSubtitle: "Suggested Selling Price",
        photoRequirements: [
          {
            id: "frame-portrait",
            label: "Framed Mother-Son Portrait (12 × 8)",
            hint: "Upload 1 Mother-Son Portrait for your 12 × 8 Frame.",
            requiredCount: 1,
            kind: "frame",
          },
          {
            id: "polaroids",
            label: "Polaroid Photos",
            hint: "Upload 5 photos for your Polaroid prints.",
            requiredCount: 5,
            kind: "polaroid",
          },
        ],
      },
      {
        id: "moms-premium",
        tierLabel: "Premium Combo",
        comboTitle: "Mom's Little Prince",
        img: catalogueAsset("moms_prince_premium", "moms-premium"),
        includedItems: [
          { qty: "One", name: "Hero Photo Frame", size: "12 × 18" },
          { qty: "6", name: "Polaroid Photos", size: "6 Photos" },
          { qty: "1 ×", name: "80-Photo A4 Album", size: "A4 · 80 Photos" },
        ],
        price: NaN,
        priceSubtitle: "Premium Combo Price",
        photoRequirements: [
          {
            id: "frame-portrait",
            label: "Hero Photo Frame (12 × 18)",
            hint: "Upload 1 portrait photo for your 12 × 18 Hero Frame.",
            requiredCount: 1,
            kind: "frame",
          },
          {
            id: "polaroids",
            label: "Polaroid Photos",
            hint: "Upload 6 photos for your Polaroid prints.",
            requiredCount: 6,
            kind: "polaroid",
          },
          {
            id: "photo-album",
            label: "80-Photo A4 Album",
            hint: "80-Photo A4 Album capacity — upload at least 1 cover/featured photo (or up to 80 photos).",
            requiredCount: 80,
            minRequiredCount: 1,
            kind: "album",
          },
        ],
      },
    ],
  },
  {
    slug: "memory-starter",
    name: "Memory Starter",
    tagline: "Small Packages, Beautiful Memories.",
    coverImg: catalogueAsset("memory_starter_c2", "collection:memory-starter"),
    options: [
      {
        id: "starter-c1",
        tierLabel: "Combo 1",
        comboTitle: "Combo 1",
        img: catalogueAsset("memory_starter_c1", "starter-c1"),
        includedItems: [
          { qty: "1 ×", name: "12 × 8 Frame", size: "12 × 8" },
          { qty: "1 ×", name: "3-Page Calendar", size: "3 Pages" },
        ],
        price: NaN,
        photoRequirements: [
          {
            id: "frame-portrait",
            label: "12 × 8 Frame",
            hint: "Upload 1 photo for your 12 × 8 Frame.",
            requiredCount: 1,
            kind: "frame",
          },
          {
            id: "calendar-pages",
            label: "3-Page Calendar",
            hint: "Upload 3 photos for your 3-Page Calendar.",
            requiredCount: 3,
            kind: "calendar",
          },
        ],
      },
      {
        id: "starter-c2",
        tierLabel: "Combo 2",
        comboTitle: "Combo 2",
        img: catalogueAsset("memory_starter_c2", "starter-c2"),
        includedItems: [
          { qty: "1 ×", name: "12 × 8 Frame", size: "12 × 8" },
          { qty: "1 ×", name: "3-Page Calendar", size: "3 Pages" },
          { qty: "10 ×", name: "Polaroid Photos", size: "10 Photos" },
        ],
        price: NaN,
        photoRequirements: [
          {
            id: "frame-portrait",
            label: "12 × 8 Frame",
            hint: "Upload 1 photo for your 12 × 8 Frame.",
            requiredCount: 1,
            kind: "frame",
          },
          {
            id: "calendar-pages",
            label: "3-Page Calendar",
            hint: "Upload 3 photos for your 3-Page Calendar.",
            requiredCount: 3,
            kind: "calendar",
          },
          {
            id: "polaroids",
            label: "Polaroid Photos",
            hint: "Upload 10 photos for your Polaroid prints.",
            requiredCount: 10,
            kind: "polaroid",
          },
        ],
      },
    ],
  },
  {
    slug: "friends-forever",
    name: "Friends Forever",
    tagline: "Some Memories Are Better When Shared With Friends.",
    coverImg: catalogueAsset("friends_forever_c2", "collection:friends-forever"),
    options: [
      {
        id: "friends-c1",
        tierLabel: "Combo 1",
        comboTitle: "Combo 1",
        img: catalogueAsset("friends_forever_c1", "friends-c1"),
        includedItems: [
          { qty: "1 ×", name: "12 × 8 Frame", size: "12 × 8" },
          { qty: "1 ×", name: "3-Page Calendar", size: "3 Pages" },
          { qty: "10 ×", name: "Polaroid Photos", size: "10 Photos" },
        ],
        price: NaN,
        photoRequirements: [
          {
            id: "frame-portrait",
            label: "12 × 8 Frame",
            hint: "Upload 1 group photo for your 12 × 8 Frame.",
            requiredCount: 1,
            kind: "frame",
          },
          {
            id: "calendar-pages",
            label: "3-Page Calendar",
            hint: "Upload 3 photos for your 3-Page Calendar.",
            requiredCount: 3,
            kind: "calendar",
          },
          {
            id: "polaroids",
            label: "Polaroid Photos",
            hint: "Upload 10 photos for your Polaroid prints.",
            requiredCount: 10,
            kind: "polaroid",
          },
        ],
      },
      {
        id: "friends-c2",
        tierLabel: "Combo 2",
        comboTitle: "Combo 2",
        img: catalogueAsset("friends_forever_c2", "friends-c2"),
        includedItems: [
          { qty: "1 ×", name: "12 × 18 Frame", size: "12 × 18" },
          { qty: "1 ×", name: "6-Page Calendar", size: "6 Pages" },
          { qty: "20 ×", name: "Polaroid Photos", size: "20 Photos" },
        ],
        price: NaN,
        photoRequirements: [
          {
            id: "frame-portrait",
            label: "12 × 18 Frame",
            hint: "Upload 1 hero group photo for your 12 × 18 Frame.",
            requiredCount: 1,
            kind: "frame",
          },
          {
            id: "calendar-pages",
            label: "6-Page Calendar",
            hint: "Upload 6 photos for your 6-Page Calendar.",
            requiredCount: 6,
            kind: "calendar",
          },
          {
            id: "polaroids",
            label: "Polaroid Photos",
            hint: "Upload 20 photos for your Polaroid prints.",
            requiredCount: 20,
            kind: "polaroid",
          },
        ],
      },
    ],
  },
  {
    slug: "teachers-memories",
    name: "Teacher's Memories",
    tagline: "A Little Appreciation. A Lifetime of Memories.",
    coverImg: catalogueAsset("teacher_c1", "collection:teachers-memories"),
    options: [
      {
        id: "teacher-c1",
        tierLabel: "Combo 1",
        comboTitle: "Combo 1",
        img: catalogueAsset("teacher_c1", "teacher-c1"),
        includedItems: [
          { qty: "1 ×", name: "12 × 8 Frame", size: "12 × 8" },
          { qty: "1 ×", name: "3-Page Calendar", size: "3 Pages" },
          { qty: "15 ×", name: "Polaroid Photos", size: "15 Photos" },
        ],
        price: NaN,
        photoRequirements: [
          {
            id: "frame-portrait",
            label: "12 × 8 Frame",
            hint: "Upload 1 photo for your 12 × 8 Frame.",
            requiredCount: 1,
            kind: "frame",
          },
          {
            id: "calendar-pages",
            label: "3-Page Calendar",
            hint: "Upload 3 photos for your 3-Page Calendar.",
            requiredCount: 3,
            kind: "calendar",
          },
          {
            id: "polaroids",
            label: "Polaroid Photos",
            hint: "Upload 15 photos for your Polaroid prints.",
            requiredCount: 15,
            kind: "polaroid",
          },
        ],
      },
      {
        id: "teacher-c2",
        tierLabel: "Combo 2",
        comboTitle: "Combo 2",
        img: catalogueAsset("teacher_c2", "teacher-c2"),
        includedItems: [
          { qty: "1 ×", name: "12 × 18 Frame", size: "12 × 18" },
          { qty: "1 ×", name: "6-Page Calendar", size: "6 Pages" },
        ],
        price: NaN,
        photoRequirements: [
          {
            id: "frame-portrait",
            label: "12 × 18 Frame",
            hint: "Upload 1 photo for your 12 × 18 Frame.",
            requiredCount: 1,
            kind: "frame",
          },
          {
            id: "calendar-pages",
            label: "6-Page Calendar",
            hint: "Upload 6 photos for your 6-Page Calendar.",
            requiredCount: 6,
            kind: "calendar",
          },
        ],
      },
      {
        id: "teacher-c3",
        tierLabel: "Combo 3",
        comboTitle: "Combo 3",
        img: catalogueAsset("teacher_c3", "teacher-c3"),
        includedItems: [
          { qty: "1 ×", name: "80 Photos Album", size: "80 Photos" },
          { qty: "1 ×", name: "12 × 8 Frame", size: "12 × 8" },
          { qty: "1 ×", name: "3-Page Calendar", size: "3 Pages" },
        ],
        price: NaN,
        upgradeOption: {
          label: "Upgrade to Premium Album",
          extraPrice: NaN,
        },
        photoRequirements: [
          {
            id: "photo-album",
            label: "80 Photos Album",
            hint: "80-Photo Album capacity — upload at least 1 cover/featured photo (or up to 80 photos).",
            requiredCount: 80,
            minRequiredCount: 1,
            kind: "album",
          },
          {
            id: "frame-portrait",
            label: "12 × 8 Frame",
            hint: "Upload 1 photo for your 12 × 8 Frame.",
            requiredCount: 1,
            kind: "frame",
          },
          {
            id: "calendar-pages",
            label: "3-Page Calendar",
            hint: "Upload 3 photos for your 3-Page Calendar.",
            requiredCount: 3,
            kind: "calendar",
          },
        ],
      },
    ],
  },
  {
    slug: "timeless-memories",
    name: "Timeless Memories",
    tagline: "Because Some Moments Deserve to Be Remembered Forever.",
    coverImg: catalogueAsset("timeless_c1", "collection:timeless-memories"),
    options: [
      {
        id: "timeless-c1",
        tierLabel: "Combo 1",
        comboTitle: "Combo 1",
        img: catalogueAsset("timeless_c1", "timeless-c1"),
        includedItems: [
          { qty: "1 ×", name: "100 Photos Album", size: "100 Photos" },
          { qty: "1 ×", name: "12 × 8 Frame", size: "12 × 8" },
          { qty: "1 ×", name: "6-Page Calendar", size: "6 Pages" },
        ],
        price: NaN,
        upgradeOption: {
          label: "Upgrade to Premium Album",
          extraPrice: NaN,
        },
        photoRequirements: [
          {
            id: "photo-album",
            label: "100 Photos Album",
            hint: "100-Photo Album capacity — upload at least 1 cover/featured photo (or up to 100 photos).",
            requiredCount: 100,
            minRequiredCount: 1,
            kind: "album",
          },
          {
            id: "frame-portrait",
            label: "12 × 8 Frame",
            hint: "Upload 1 portrait photo for your 12 × 8 Frame.",
            requiredCount: 1,
            kind: "frame",
          },
          {
            id: "calendar-pages",
            label: "6-Page Calendar",
            hint: "Upload 6 photos for your 6-Page Calendar.",
            requiredCount: 6,
            kind: "calendar",
          },
        ],
      },
      {
        id: "timeless-c2",
        tierLabel: "Combo 2",
        comboTitle: "Combo 2",
        img: catalogueAsset("timeless_c2", "timeless-c2"),
        includedItems: [
          { qty: "1 ×", name: "100 Photos Album", size: "100 Photos" },
          { qty: "1 ×", name: "12 × 18 Frame", size: "12 × 18" },
          { qty: "1 ×", name: "3-Page Calendar", size: "3 Pages" },
        ],
        price: NaN,
        upgradeOption: {
          label: "Upgrade to Premium Album",
          extraPrice: NaN,
        },
        photoRequirements: [
          {
            id: "photo-album",
            label: "100 Photos Album",
            hint: "100-Photo Album capacity — upload at least 1 cover/featured photo (or up to 100 photos).",
            requiredCount: 100,
            minRequiredCount: 1,
            kind: "album",
          },
          {
            id: "frame-portrait",
            label: "12 × 18 Frame",
            hint: "Upload 1 portrait photo for your 12 × 18 Frame.",
            requiredCount: 1,
            kind: "frame",
          },
          {
            id: "calendar-pages",
            label: "3-Page Calendar",
            hint: "Upload 3 photos for your 3-Page Calendar.",
            requiredCount: 3,
            kind: "calendar",
          },
        ],
      },
    ],
  },
  {
    slug: "department-chronicles",
    name: "Department Chronicles",
    tagline: "One Department. Countless Memories. One Beautiful Collection.",
    coverImg: catalogueAsset("dept_c1", "collection:department-chronicles"),
    options: [
      {
        id: "dept-c1",
        tierLabel: "Combo 1",
        comboTitle: "Combo 1",
        img: catalogueAsset("dept_c1", "dept-c1"),
        includedItems: [
          { qty: "1 ×", name: "12 × 18 Frame", size: "12 × 18" },
          { qty: "1 ×", name: "80 Photos Album", size: "80 Photos" },
        ],
        price: NaN,
        upgradeOption: {
          label: "Upgrade to Premium Album",
          extraPrice: NaN,
        },
        photoRequirements: [
          {
            id: "frame-portrait",
            label: "12 × 18 Frame",
            hint: "Upload 1 department photo for your 12 × 18 Frame.",
            requiredCount: 1,
            kind: "frame",
          },
          {
            id: "photo-album",
            label: "80 Photos Album",
            hint: "80-Photo Album capacity — upload at least 1 cover/featured photo (or up to 80 photos).",
            requiredCount: 80,
            minRequiredCount: 1,
            kind: "album",
          },
        ],
      },
      {
        id: "dept-c2",
        tierLabel: "Combo 2",
        comboTitle: "Combo 2",
        img: catalogueAsset("dept_c2", "dept-c2"),
        includedItems: [
          { qty: "1 ×", name: "150 Photos Album", size: "150 Photos" },
          { qty: "1 ×", name: "12 × 8 Frame", size: "12 × 8" },
        ],
        price: NaN,
        upgradeOption: {
          label: "Upgrade to Premium Album",
          extraPrice: NaN,
        },
        photoRequirements: [
          {
            id: "photo-album",
            label: "150 Photos Album",
            hint: "150-Photo Album capacity — upload at least 1 cover/featured photo (or up to 150 photos).",
            requiredCount: 150,
            minRequiredCount: 1,
            kind: "album",
          },
          {
            id: "frame-portrait",
            label: "12 × 8 Frame",
            hint: "Upload 1 department photo for your 12 × 8 Frame.",
            requiredCount: 1,
            kind: "frame",
          },
        ],
      },
      {
        id: "dept-c3",
        tierLabel: "Combo 3",
        comboTitle: "Combo 3",
        img: catalogueAsset("dept_c3", "dept-c3"),
        includedItems: [
          { qty: "1 ×", name: "100 Photos Album", size: "100 Photos" },
          { qty: "1 ×", name: "6-Page Calendar", size: "6 Pages" },
        ],
        price: NaN,
        upgradeOption: {
          label: "Upgrade to Premium Album",
          extraPrice: NaN,
        },
        photoRequirements: [
          {
            id: "photo-album",
            label: "100 Photos Album",
            hint: "100-Photo Album capacity — upload at least 1 cover/featured photo (or up to 100 photos).",
            requiredCount: 100,
            minRequiredCount: 1,
            kind: "album",
          },
          {
            id: "calendar-pages",
            label: "6-Page Calendar",
            hint: "Upload 6 photos for your 6-Page Calendar.",
            requiredCount: 6,
            kind: "calendar",
          },
        ],
      },
      {
        id: "dept-c4",
        tierLabel: "Combo 4",
        comboTitle: "Combo 4",
        img: catalogueAsset("dept_c4", "dept-c4"),
        includedItems: [
          { qty: "1 ×", name: "6-Page Calendar", size: "6 Pages" },
          { qty: "1 ×", name: "80 Photos Album", size: "80 Photos" },
        ],
        price: NaN,
        upgradeOption: {
          label: "Upgrade to Premium Album",
          extraPrice: NaN,
        },
        photoRequirements: [
          {
            id: "calendar-pages",
            label: "6-Page Calendar",
            hint: "Upload 6 photos for your 6-Page Calendar.",
            requiredCount: 6,
            kind: "calendar",
          },
          {
            id: "photo-album",
            label: "80 Photos Album",
            hint: "80-Photo Album capacity — upload at least 1 cover/featured photo (or up to 80 photos).",
            requiredCount: 80,
            minRequiredCount: 1,
            kind: "album",
          },
        ],
      },
    ],
  },
  {
    slug: "signature-collection",
    name: "Signature Collection",
    tagline: "Premium Memories Deserve a Premium Touch.",
    coverImg: catalogueAsset("sig_c2", "collection:signature-collection"),
    options: [
      {
        id: "sig-c1",
        tierLabel: "Combo 1",
        comboTitle: "Combo 1",
        img: catalogueAsset("sig_c1", "sig-c1"),
        includedItems: [
          { qty: "1 ×", name: "80 Photos A3 Premium Album", size: "A3 · 80 Photos" },
          { qty: "1 ×", name: "6-Page Calendar", size: "6 Pages" },
        ],
        price: NaN,
        upgradeOption: {
          label: "Upgrade to Signature Album (Pad with Bag)",
          extraPrice: NaN,
        },
        photoRequirements: [
          {
            id: "photo-album",
            label: "80 Photos A3 Premium Album",
            hint: "80-Photo Album capacity — upload at least 1 cover/featured photo (or up to 80 photos).",
            requiredCount: 80,
            minRequiredCount: 1,
            kind: "album",
          },
          {
            id: "calendar-pages",
            label: "6-Page Calendar",
            hint: "Upload 6 photos for your 6-Page Calendar.",
            requiredCount: 6,
            kind: "calendar",
          },
        ],
      },
      {
        id: "sig-c2",
        tierLabel: "Combo 2",
        comboTitle: "Combo 2",
        img: catalogueAsset("sig_c2", "sig-c2"),
        includedItems: [
          { qty: "1 ×", name: "80 Photos Signature (Pad with Bag) Album", size: "Signature · 80 Photos" },
          { qty: "1 ×", name: "12 × 8 Frame", size: "12 × 8" },
        ],
        price: NaN,
        photoRequirements: [
          {
            id: "photo-album",
            label: "80 Photos Signature (Pad with Bag) Album",
            hint: "80-Photo Signature Album capacity — upload at least 1 cover/featured photo (or up to 80 photos).",
            requiredCount: 80,
            minRequiredCount: 1,
            kind: "album",
          },
          {
            id: "frame-portrait",
            label: "12 × 8 Frame",
            hint: "Upload 1 portrait photo for your 12 × 8 Frame.",
            requiredCount: 1,
            kind: "frame",
          },
        ],
      },
      {
        id: "sig-c3",
        tierLabel: "Combo 3",
        comboTitle: "Combo 3",
        img: catalogueAsset("sig_c3", "sig-c3"),
        includedItems: [
          { qty: "1 ×", name: "100 Photos A3 Premium Album", size: "A3 · 100 Photos" },
          { qty: "1 ×", name: "12 × 18 Frame", size: "12 × 18" },
        ],
        price: NaN,
        upgradeOption: {
          label: "Upgrade to Signature Album (Pad with Bag)",
          extraPrice: NaN,
        },
        photoRequirements: [
          {
            id: "photo-album",
            label: "100 Photos A3 Premium Album",
            hint: "100-Photo Album capacity — upload at least 1 cover/featured photo (or up to 100 photos).",
            requiredCount: 100,
            minRequiredCount: 1,
            kind: "album",
          },
          {
            id: "frame-portrait",
            label: "12 × 18 Frame",
            hint: "Upload 1 hero portrait for your 12 × 18 Frame.",
            requiredCount: 1,
            kind: "frame",
          },
        ],
      },
      {
        id: "sig-c4",
        tierLabel: "Combo 4",
        comboTitle: "Combo 4",
        img: catalogueAsset("sig_c4", "sig-c4"),
        includedItems: [
          { qty: "1 ×", name: "150 Photos Signature (Pad with Bag) Album", size: "Signature · 150 Photos" },
          { qty: "1 ×", name: "12 × 8 Frame", size: "12 × 8" },
        ],
        price: NaN,
        photoRequirements: [
          {
            id: "photo-album",
            label: "150 Photos Signature (Pad with Bag) Album",
            hint: "150-Photo Signature Album capacity — upload at least 1 cover/featured photo (or up to 150 photos).",
            requiredCount: 150,
            minRequiredCount: 1,
            kind: "album",
          },
          {
            id: "frame-portrait",
            label: "12 × 8 Frame",
            hint: "Upload 1 portrait photo for your 12 × 8 Frame.",
            requiredCount: 1,
            kind: "frame",
          },
        ],
      },
      {
        id: "sig-c5",
        tierLabel: "Combo 5",
        comboTitle: "Combo 5",
        img: catalogueAsset("sig_c5", "sig-c5"),
        includedItems: [
          { qty: "1 ×", name: "200 Photos A3 Premium Album", size: "A3 · 200 Photos" },
          { qty: "1 ×", name: "6-Page Calendar", size: "6 Pages" },
        ],
        price: NaN,
        upgradeOption: {
          label: "Upgrade to Signature Album (Pad with Bag)",
          extraPrice: NaN,
        },
        photoRequirements: [
          {
            id: "photo-album",
            label: "200 Photos A3 Premium Album",
            hint: "200-Photo Album capacity — upload at least 1 cover/featured photo (or up to 200 photos).",
            requiredCount: 200,
            minRequiredCount: 1,
            kind: "album",
          },
          {
            id: "calendar-pages",
            label: "6-Page Calendar",
            hint: "Upload 6 photos for your 6-Page Calendar.",
            requiredCount: 6,
            kind: "calendar",
          },
        ],
      },
      {
        id: "sig-c6",
        tierLabel: "Combo 6",
        comboTitle: "Combo 6",
        img: catalogueAsset("sig_c6", "sig-c6"),
        includedItems: [
          { qty: "1 ×", name: "200 Photos Signature (Pad with Bag) Album", size: "Signature · 200 Photos" },
          { qty: "1 ×", name: "12 × 18 Frame", size: "12 × 18" },
        ],
        price: NaN,
        photoRequirements: [
          {
            id: "photo-album",
            label: "200 Photos Signature (Pad with Bag) Album",
            hint: "200-Photo Signature Album capacity — upload at least 1 cover/featured photo (or up to 200 photos).",
            requiredCount: 200,
            minRequiredCount: 1,
            kind: "album",
          },
          {
            id: "frame-portrait",
            label: "12 × 18 Frame",
            hint: "Upload 1 hero portrait for your 12 × 18 Frame.",
            requiredCount: 1,
            kind: "frame",
          },
        ],
      },
    ],
  },
  {
    slug: "my-gang",
    name: "My Gang",
    tagline: "Good Times. Crazy Friends. Unforgettable Memories.",
    coverImg: catalogueAsset("mygang_c3", "collection:my-gang"),
    options: [
      {
        id: "gang-c1",
        tierLabel: "Combo 1",
        comboTitle: "Combo 1",
        img: catalogueAsset("mygang_c1", "gang-c1"),
        includedItems: [
          { qty: "2 Pieces", name: "12 × 8 Frame × 2 Pieces", size: "12 × 8" },
        ],
        price: NaN,
        photoRequirements: [
          {
            id: "frame-portrait",
            label: "12 × 8 Frame × 2 Pieces",
            hint: "Upload 2 photos — one for each 12 × 8 Frame.",
            requiredCount: 2,
            kind: "frame",
          },
        ],
      },
      {
        id: "gang-c2",
        tierLabel: "Combo 2",
        comboTitle: "Combo 2",
        img: catalogueAsset("mygang_c2", "gang-c2"),
        includedItems: [
          { qty: "3 ×", name: "3 × (12 × 8 Frame)", size: "12 × 8" },
          { qty: "3 ×", name: "3-Page Calendar × 3", size: "3 Pages" },
        ],
        price: NaN,
        photoRequirements: [
          {
            id: "frame-portrait",
            label: "3 × (12 × 8 Frame)",
            hint: "Upload 3 photos for the three 12 × 8 Frames.",
            requiredCount: 3,
            kind: "frame",
          },
          {
            id: "calendar-pages",
            label: "3-Page Calendar × 3",
            hint: "Upload 9 photos (3 photos per calendar).",
            requiredCount: 9,
            kind: "calendar",
          },
        ],
      },
      {
        id: "gang-c3",
        tierLabel: "Combo 3",
        comboTitle: "Combo 3",
        img: catalogueAsset("mygang_c3", "gang-c3"),
        includedItems: [
          { qty: "2 Pieces", name: "12 × 8 Frame (2 Pieces)", size: "12 × 8" },
          { qty: "10 ×", name: "10 Polaroid Photos", size: "10 Photos" },
        ],
        price: NaN,
        photoRequirements: [
          {
            id: "frame-portrait",
            label: "12 × 8 Frame (2 Pieces)",
            hint: "Upload 2 photos for your two 12 × 8 Frames.",
            requiredCount: 2,
            kind: "frame",
          },
          {
            id: "polaroids",
            label: "Polaroid Photos",
            hint: "Upload 10 photos for your Polaroid prints.",
            requiredCount: 10,
            kind: "polaroid",
          },
        ],
      },
      {
        id: "gang-c4",
        tierLabel: "Combo 4",
        comboTitle: "Combo 4",
        img: catalogueAsset("mygang_c4", "gang-c4"),
        includedItems: [
          { qty: "1 ×", name: "12 × 18 Frame", size: "12 × 18" },
          { qty: "20 ×", name: "20 Polaroid Photos", size: "20 Photos" },
        ],
        price: NaN,
        photoRequirements: [
          {
            id: "frame-portrait",
            label: "12 × 18 Frame",
            hint: "Upload 1 portrait photo for your 12 × 18 Frame.",
            requiredCount: 1,
            kind: "frame",
          },
          {
            id: "polaroids",
            label: "Polaroid Photos",
            hint: "Upload 20 photos for your Polaroid prints.",
            requiredCount: 20,
            kind: "polaroid",
          },
        ],
      },
      {
        id: "gang-c5",
        tierLabel: "Combo 5",
        comboTitle: "Combo 5",
        img: catalogueAsset("mygang_c5", "gang-c5"),
        includedItems: [
          { qty: "1 ×", name: "5 × 7 Journey Book", size: "5 × 7" },
          { qty: "1 ×", name: "12 × 8 Frame", size: "12 × 8" },
        ],
        price: NaN,
        priceSubtitle: "Total Combo Price",
        photoRequirements: [
          {
            id: "journey-book",
            label: "5 × 7 Journey Book",
            hint: "Upload 1–36 story or cover photos for your Journey Book.",
            requiredCount: 36,
            minRequiredCount: 1,
            kind: "journal",
          },
          {
            id: "frame-portrait",
            label: "12 × 8 Frame",
            hint: "12 × 8 Frame photo prepared with studio quote.",
            requiredCount: 1,
            kind: "frame",
          },
        ],
      },
      {
        id: "gang-c6",
        tierLabel: "Combo 6",
        comboTitle: "Combo 6",
        img: catalogueAsset("mygang_c6", "gang-c6"),
        includedItems: [
          { qty: "1 ×", name: "12 × 18 Frame", size: "12 × 18" },
          { qty: "1 ×", name: "8 × 10 Journey Book", size: "8 × 10" },
        ],
        price: NaN,
        priceSubtitle: "Total Combo Price",
        photoRequirements: [
          {
            id: "frame-portrait",
            label: "12 × 18 Frame",
            hint: "12 × 18 Frame photo prepared with studio quote.",
            requiredCount: 1,
            kind: "frame",
          },
          {
            id: "journey-book",
            label: "8 × 10 Journey Book",
            hint: "Upload 1–72 story or cover photos for your Journey Book.",
            requiredCount: 72,
            minRequiredCount: 1,
            kind: "journal",
          },
        ],
      },
    ],
  },
];

export function getComboBySlug(slug: string): ComboCollection | undefined {
  return COMBO_COLLECTIONS.find((c) => c.slug === slug);
}

/** Update the shared in-memory combo catalogue without changing the stable slug. */
export function updateComboCatalogue(updated: ComboCollection): { ok: true } | { ok: false; error: string } {
  const index = COMBO_COLLECTIONS.findIndex((combo) => combo.slug === updated.slug);
  if (index < 0) return { ok: false, error: "This combo no longer exists in the catalogue." };
  if (!updated.name?.trim() || !updated.coverImg?.trim() || !Array.isArray(updated.options) || updated.options.length === 0) {
    return { ok: false, error: "Combo name, cover image and at least one option are required." };
  }
  if (updated.options.some((option) => !option.id || !option.img?.trim() || !Number.isFinite(option.price) || option.price < 0 || !Array.isArray(option.includedItems) || !Array.isArray(option.photoRequirements))) {
    return { ok: false, error: "Every combo option needs an ID, image, valid price, included items and photo requirements." };
  }
  const previous = COMBO_COLLECTIONS[index];
  const prices = (c: ComboCollection) => c.options.map(o => [o.id,o.price,o.upgradeOption?.extraPrice]);
  if (JSON.stringify(prices(updated)) !== JSON.stringify(prices(previous))) return {ok:false,error:"Combo pricing and sellable variants are managed by the database."};
  Object.assign(previous, updated);
  if (typeof window !== "undefined") window.dispatchEvent(new Event("mp-catalogue-updated"));
  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return { ok: true };
}

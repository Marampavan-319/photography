import type { ComboCollection } from "@/types/store";

// Verbatim combo collections, included products, quantities, sizes, upgrade options, and pricing
// from the Mindful Memories Photo Studio Pricing Catalogue PDF.
// Every photo-requiring product included in a combo has its own dedicated photo upload requirement.
export const COMBO_COLLECTIONS: ComboCollection[] = [
  {
    slug: "family-collection",
    name: "Family Collection",
    tagline: "Every Family Has a Story Worth Keeping Forever.",
    coverImg: "/images/catalogue/family_memories_premium.jpg",
    options: [
      {
        id: "family-budget",
        tierLabel: "Budget Combo",
        comboTitle: "Family Mini",
        img: "/images/catalogue/family_mini_budget.jpg",
        includedItems: [
          { qty: "1 (One)", name: "Framed Family Portrait", size: "12 × 8" },
          { qty: "1 (One)", name: "Wall-Mounted 3-Page Calendar", size: "3 Pages" },
          { qty: "5 (Five)", name: "Polaroid Photos", size: "5 Photos" },
        ],
        price: 799,
        priceSubtitle: "Suggested Selling Price",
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
        img: "/images/catalogue/family_memories_premium.jpg",
        includedItems: [
          { qty: "1 (One)", name: "Framed Family Portrait", size: "12 × 18" },
          { qty: "1 (One)", name: "100-Photo A4 Album", size: "A4 · 100 Photos" },
          { qty: "1 (One)", name: "Wall-Mounted 6-Page Calendar", size: "6 Pages" },
          { qty: "10 (Ten)", name: "Polaroid Photos", size: "10 Photos" },
          { qty: "1 (One)", name: "Journey Book", size: "Contact for Price" },
        ],
        price: 3747,
        priceSubtitle: "Product subtotal before Journey Book",
        extraNote: "Journey Book: Contact for Price",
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
          {
            id: "journey-book",
            label: "Journey Book",
            hint: "Upload at least 1 story/cover photo for your Journey Book (up to 20 photos).",
            requiredCount: 20,
            minRequiredCount: 1,
            kind: "journal",
          },
        ],
      },
    ],
  },
  {
    slug: "dads-little-princess",
    name: "Dad's Little Princess",
    tagline: "For the Man Who Will Always Be Her First Hero.",
    coverImg: "/images/catalogue/dads_love_budget.jpg",
    options: [
      {
        id: "dads-budget",
        tierLabel: "Budget Combo",
        comboTitle: "Daddy's Love",
        img: "/images/catalogue/dads_love_budget.jpg",
        includedItems: [
          { qty: "1 ×", name: "Framed Father-Daughter Portrait", size: "12 × 8" },
          { qty: "5 ×", name: "Polaroid Photos", size: "5 Photos" },
        ],
        price: 449,
        priceSubtitle: "Suggested Selling Price",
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
        img: "/images/catalogue/dads_princess_premium.jpg",
        includedItems: [
          { qty: "1 ×", name: "Hero Photo Frame", size: "12 × 18" },
          { qty: "6 ×", name: "Polaroid Photos", size: "6 Photos" },
          { qty: "1 ×", name: "80-Photo A4 Album", size: "A4 · 80 Photos" },
          { qty: "1 ×", name: "Journey Book", size: "Contact for Price" },
        ],
        price: 2858,
        priceSubtitle: "Product subtotal before Journey Book",
        extraNote: "Journey Book: Contact for Price",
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
          {
            id: "journey-book",
            label: "Journey Book",
            hint: "Upload at least 1 story/cover photo for your Journey Book (up to 20 photos).",
            requiredCount: 20,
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
    coverImg: "/images/catalogue/moms_champ_budget.jpg",
    options: [
      {
        id: "moms-budget",
        tierLabel: "Budget Combo",
        comboTitle: "Mom's Little Champ",
        img: "/images/catalogue/moms_champ_budget.jpg",
        includedItems: [
          { qty: "One", name: "Framed Mother-Son Portrait", size: "12 × 8" },
          { qty: "5", name: "Polaroid Photos", size: "5 Photos" },
        ],
        price: 449,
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
        img: "/images/catalogue/moms_prince_premium.jpg",
        includedItems: [
          { qty: "One", name: "Hero Photo Frame", size: "12 × 18" },
          { qty: "6", name: "Polaroid Photos", size: "6 Photos" },
          { qty: "1 ×", name: "80-Photo A4 Album", size: "A4 · 80 Photos" },
          { qty: "1 ×", name: "Journey Book", size: "Contact for Price" },
        ],
        price: 2858,
        priceSubtitle: "Product subtotal before Journey Book",
        extraNote: "Journey Book: Contact for Price",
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
          {
            id: "journey-book",
            label: "Journey Book",
            hint: "Upload at least 1 story/cover photo for your Journey Book (up to 20 photos).",
            requiredCount: 20,
            minRequiredCount: 1,
            kind: "journal",
          },
        ],
      },
    ],
  },
  {
    slug: "memory-starter",
    name: "Memory Starter",
    tagline: "Small Packages, Beautiful Memories.",
    coverImg: "/images/catalogue/memory_starter_c2.jpg",
    options: [
      {
        id: "starter-c1",
        tierLabel: "Combo 1",
        comboTitle: "Combo 1",
        img: "/images/catalogue/memory_starter_c1.jpg",
        includedItems: [
          { qty: "1 ×", name: "12 × 8 Frame", size: "12 × 8" },
          { qty: "1 ×", name: "3-Page Calendar", size: "3 Pages" },
        ],
        price: 699,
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
        img: "/images/catalogue/memory_starter_c2.jpg",
        includedItems: [
          { qty: "1 ×", name: "12 × 8 Frame", size: "12 × 8" },
          { qty: "1 ×", name: "3-Page Calendar", size: "3 Pages" },
          { qty: "10 ×", name: "Polaroid Photos", size: "10 Photos" },
        ],
        price: 799,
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
    coverImg: "/images/catalogue/friends_forever_c2.jpg",
    options: [
      {
        id: "friends-c1",
        tierLabel: "Combo 1",
        comboTitle: "Combo 1",
        img: "/images/catalogue/friends_forever_c1.jpg",
        includedItems: [
          { qty: "1 ×", name: "12 × 8 Frame", size: "12 × 8" },
          { qty: "1 ×", name: "3-Page Calendar", size: "3 Pages" },
        ],
        price: 699,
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
        ],
      },
      {
        id: "friends-c2",
        tierLabel: "Combo 2",
        comboTitle: "Combo 2",
        img: "/images/catalogue/friends_forever_c2.jpg",
        includedItems: [
          { qty: "1 ×", name: "12 × 18 Frame", size: "12 × 18" },
          { qty: "1 ×", name: "6-Page Calendar", size: "6 Pages" },
          { qty: "20 ×", name: "Polaroid Photos", size: "20 Photos" },
        ],
        price: 1399,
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
    coverImg: "/images/catalogue/teacher_c1.jpg",
    options: [
      {
        id: "teacher-c1",
        tierLabel: "Combo 1",
        comboTitle: "Combo 1",
        img: "/images/catalogue/teacher_c1.jpg",
        includedItems: [
          { qty: "1 ×", name: "12 × 8 Frame", size: "12 × 8" },
          { qty: "1 ×", name: "3-Page Calendar", size: "3 Pages" },
          { qty: "15 ×", name: "Polaroid Photos", size: "15 Photos" },
        ],
        price: 849,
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
        img: "/images/catalogue/teacher_c2.jpg",
        includedItems: [
          { qty: "1 ×", name: "12 × 18 Frame", size: "12 × 18" },
          { qty: "1 ×", name: "6-Page Calendar", size: "6 Pages" },
        ],
        price: 1199,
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
        img: "/images/catalogue/teacher_c3.jpg",
        includedItems: [
          { qty: "1 ×", name: "80 Photos Album", size: "80 Photos" },
          { qty: "1 ×", name: "12 × 8 Frame", size: "12 × 8" },
          { qty: "1 ×", name: "3-Page Calendar", size: "3 Pages" },
        ],
        price: 2799,
        upgradeOption: {
          label: "Pay ₹600 extra to upgrade to Premium Album",
          extraPrice: 600,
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
    coverImg: "/images/catalogue/timeless_c1.jpg",
    options: [
      {
        id: "timeless-c1",
        tierLabel: "Combo 1",
        comboTitle: "Combo 1",
        img: "/images/catalogue/timeless_c1.jpg",
        includedItems: [
          { qty: "1 ×", name: "100 Photos Album", size: "100 Photos" },
          { qty: "1 ×", name: "12 × 8 Frame", size: "12 × 8" },
          { qty: "1 ×", name: "6-Page Calendar", size: "6 Pages" },
        ],
        price: 3299,
        upgradeOption: {
          label: "Pay ₹600 extra to upgrade to Premium Album",
          extraPrice: 600,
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
        img: "/images/catalogue/timeless_c2.jpg",
        includedItems: [
          { qty: "1 ×", name: "100 Photos Album", size: "100 Photos" },
          { qty: "1 ×", name: "12 × 18 Frame", size: "12 × 18" },
          { qty: "1 ×", name: "3-Page Calendar", size: "3 Pages" },
        ],
        price: 3199,
        upgradeOption: {
          label: "Pay ₹600 extra to upgrade to Premium Album",
          extraPrice: 600,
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
    coverImg: "/images/catalogue/dept_c1.jpg",
    options: [
      {
        id: "dept-c1",
        tierLabel: "Combo 1",
        comboTitle: "Combo 1",
        img: "/images/catalogue/dept_c1.jpg",
        includedItems: [
          { qty: "1 ×", name: "12 × 18 Frame", size: "12 × 18" },
          { qty: "1 ×", name: "80 Photos Album", size: "80 Photos" },
        ],
        price: 2699,
        upgradeOption: {
          label: "Pay ₹600 extra to upgrade to Premium Album",
          extraPrice: 600,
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
        img: "/images/catalogue/dept_c2.jpg",
        includedItems: [
          { qty: "1 ×", name: "150 Photos Album", size: "150 Photos" },
          { qty: "1 ×", name: "12 × 8 Frame", size: "12 × 8" },
        ],
        price: 3299,
        upgradeOption: {
          label: "Pay ₹700 extra to upgrade to Premium Album",
          extraPrice: 700,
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
        img: "/images/catalogue/dept_c3.jpg",
        includedItems: [
          { qty: "1 ×", name: "100 Photos Album", size: "100 Photos" },
          { qty: "1 ×", name: "6-Page Calendar", size: "6 Pages" },
        ],
        price: 2999,
        upgradeOption: {
          label: "Pay ₹600 extra to upgrade to Premium Album",
          extraPrice: 600,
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
        img: "/images/catalogue/dept_c4.jpg",
        includedItems: [
          { qty: "1 ×", name: "6-Page Calendar", size: "6 Pages" },
          { qty: "1 ×", name: "80 Photos Album", size: "80 Photos" },
        ],
        price: 2799,
        upgradeOption: {
          label: "Pay ₹600 extra to upgrade to Premium Album",
          extraPrice: 600,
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
    coverImg: "/images/catalogue/sig_c2.jpg",
    options: [
      {
        id: "sig-c1",
        tierLabel: "Combo 1",
        comboTitle: "Combo 1",
        img: "/images/catalogue/sig_c1.jpg",
        includedItems: [
          { qty: "1 ×", name: "80 Photos A3 Premium Album", size: "A3 · 80 Photos" },
          { qty: "1 ×", name: "6-Page Calendar", size: "6 Pages" },
        ],
        price: 3349,
        upgradeOption: {
          label: "Pay ₹500 extra to upgrade to Signature Album (Pad with Bag)",
          extraPrice: 500,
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
        img: "/images/catalogue/sig_c2.jpg",
        includedItems: [
          { qty: "1 ×", name: "80 Photos Signature (Pad with Bag) Album", size: "Signature · 80 Photos" },
          { qty: "1 ×", name: "12 × 8 Frame", size: "12 × 8" },
        ],
        price: 3599,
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
        img: "/images/catalogue/sig_c3.jpg",
        includedItems: [
          { qty: "1 ×", name: "100 Photos A3 Premium Album", size: "A3 · 100 Photos" },
          { qty: "1 ×", name: "12 × 18 Frame", size: "12 × 18" },
        ],
        price: 3499,
        upgradeOption: {
          label: "Pay ₹500 extra to upgrade to Signature Album (Pad with Bag)",
          extraPrice: 500,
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
        img: "/images/catalogue/sig_c4.jpg",
        includedItems: [
          { qty: "1 ×", name: "150 Photos Signature (Pad with Bag) Album", size: "Signature · 150 Photos" },
          { qty: "1 ×", name: "12 × 8 Frame", size: "12 × 8" },
        ],
        price: 4399,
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
        img: "/images/catalogue/sig_c5.jpg",
        includedItems: [
          { qty: "1 ×", name: "200 Photos A3 Premium Album", size: "A3 · 200 Photos" },
          { qty: "1 ×", name: "6-Page Calendar", size: "6 Pages" },
        ],
        price: 4999,
        upgradeOption: {
          label: "Pay ₹400 extra to upgrade to Signature Album (Pad with Bag)",
          extraPrice: 400,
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
        img: "/images/catalogue/sig_c6.jpg",
        includedItems: [
          { qty: "1 ×", name: "200 Photos Signature (Pad with Bag) Album", size: "Signature · 200 Photos" },
          { qty: "1 ×", name: "12 × 18 Frame", size: "12 × 18" },
        ],
        price: 5299,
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
    coverImg: "/images/catalogue/mygang_c3.jpg",
    options: [
      {
        id: "gang-c1",
        tierLabel: "Combo 1",
        comboTitle: "Combo 1",
        img: "/images/catalogue/mygang_c1.jpg",
        includedItems: [
          { qty: "2 Pieces", name: "12 × 8 Frame × 2 Pieces", size: "12 × 8" },
        ],
        price: 749,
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
        img: "/images/catalogue/mygang_c2.jpg",
        includedItems: [
          { qty: "3 ×", name: "3 × (12 × 8 Frame)", size: "12 × 8" },
          { qty: "3 ×", name: "3-Page Calendar × 3", size: "3 Pages" },
        ],
        price: 2099,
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
        img: "/images/catalogue/mygang_c3.jpg",
        includedItems: [
          { qty: "2 Pieces", name: "12 × 8 Frame (2 Pieces)", size: "12 × 8" },
          { qty: "10 ×", name: "10 Polaroid Photos", size: "10 Photos" },
        ],
        price: 849,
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
        img: "/images/catalogue/mygang_c4.jpg",
        includedItems: [
          { qty: "1 ×", name: "12 × 18 Frame", size: "12 × 18" },
          { qty: "20 ×", name: "20 Polaroid Photos", size: "20 Photos" },
        ],
        price: 749,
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
        img: "/images/catalogue/mygang_c5.jpg",
        includedItems: [
          { qty: "1 ×", name: "Journey Book", size: "Price on Request" },
          { qty: "1 ×", name: "12 × 8 Frame", size: "12 × 8" },
        ],
        price: 0,
        priceOnRequest: true,
        priceSubtitle: "Price on Request",
        photoRequirements: [
          {
            id: "journey-book",
            label: "Journey Book",
            hint: "Journey Book story photos prepared with studio quote.",
            requiredCount: 20,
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
        img: "/images/catalogue/mygang_c6.jpg",
        includedItems: [
          { qty: "1 ×", name: "12 × 18 Frame", size: "12 × 18" },
          { qty: "1 ×", name: "Journey Book", size: "Price on Request" },
        ],
        price: 0,
        priceOnRequest: true,
        priceSubtitle: "Price on Request",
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
            label: "Journey Book",
            hint: "Journey Book story photos prepared with studio quote.",
            requiredCount: 20,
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
  COMBO_COLLECTIONS[index] = { ...updated };
  if (typeof window !== "undefined") window.dispatchEvent(new Event("mp-catalogue-updated"));
  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return { ok: true };
}

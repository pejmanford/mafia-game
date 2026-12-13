import type { Role } from "./role.ts";

export const roleDefinitions: Role[] = [
  {
    id: "godfather",
    name: "پدرخوانده",
    team: "MAFIA",
    description:
      "رئیس مافیا. هر شب همراه تیم مافیا یک نفر را حذف می‌کند و برای بازپرس مثل یک شهروند دیده می‌شود.",
    nightAction: "KILL",
    nightPriority: 10,
    appearsAs: "citizen",
  },
  {
    id: "capo",
    name: "کاپو",
    team: "MAFIA",
    description:
      "افسر مافیا. اگر شلیک شب روی هدف خودش باشد، تیر او با هیچ درمانی جبران نمی‌شود.",
    nightAction: "KILL",
    nightPriority: 10,
  },
  {
    id: "mafia",
    name: "مافیا",
    team: "MAFIA",
    description:
      "عضو تیم مافیا. هر شب همراه هم‌تیمی‌ها یک نفر را حذف می‌کند.",
    nightAction: "KILL",
    nightPriority: 10,
  },
  {
    id: "doctor",
    name: "دکتر",
    team: "CITIZEN",
    description:
      "هر شب یک نفر را درمان می‌کند و او را از شلیک مافیا و تکاور نجات می‌دهد. می‌تواند خودش را هم درمان کند.",
    nightAction: "SAVE",
    nightPriority: 40,
    canActFirstNight: true,
  },
  {
    id: "detective",
    name: "بازپرس",
    team: "CITIZEN",
    description:
      "هر شب تیم یک بازیکن را بررسی می‌کند و می‌فهمد مافیا است یا شهروند. پدرخوانده برای او شهروند دیده می‌شود.",
    nightAction: "INVESTIGATE",
    nightPriority: 30,
    canActFirstNight: true,
  },
  {
    id: "sherlock",
    name: "شرلوک",
    team: "CITIZEN",
    description:
      "هر شب نقش دقیق یک بازیکن را می‌بیند؛ قدرتمندتر از بازپرس اما بیشتر در معرض خطر است.",
    nightAction: "INVESTIGATE",
    nightPriority: 30,
    canActFirstNight: true,
  },
  {
    id: "commando",
    name: "تکاور",
    team: "CITIZEN",
    description:
      "یک تیر جنگی دارد و می‌تواند در شب شلیک کند. اگر اشتباه بزند، به تیم شهر کمک نکرده است.",
    nightAction: "SHOOT",
    nightPriority: 20,
    maxUses: 1,
    canActFirstNight: true,
  },
  {
    id: "citizen",
    name: "شهروند",
    team: "CITIZEN",
    description:
      "نقش ویژه‌ای ندارد. با بحث و رأی‌گیری باید مافیا را پیدا کند.",
  },
  {
    id: "zodiac",
    name: "زودیاک",
    team: "NEUTRAL",
    description:
      "قاتل مستقل. برای برد باید تنها بازمانده بازی باشد.",
    nightAction: "KILL",
    nightPriority: 15,
    canActFirstNight: true,
  },
];

export function getRole(roleId: string): Role | undefined {
  return roleDefinitions.find((role) => role.id === roleId);
}

export function requireRole(roleId: string): Role {
  const role = getRole(roleId);

  if (!role) {
    throw new Error(`Unknown role: ${roleId}`);
  }

  return role;
}

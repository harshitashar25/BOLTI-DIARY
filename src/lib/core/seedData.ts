// Synthetic seed, computed relative to "today". Pure: the client writes it to Dexie.
import type { Asha, Beneficiary, Household, VisitType } from "./types";
import { addDays } from "./dates";

export const ASHA: Asha = { id: "ASHA-RMP-014", name: "Sunita Devi", nameHi: "सुनीता देवी", village: "Rampur" };
export const ANM = { name: "Kavita Singh", nameHi: "कविता सिंह", phone: "9000000000", label: "ANM (demo)" };

export interface DueItem {
  id: string;
  date: string;
  beneficiaryId: string;
  type: VisitType;
  labelHi: string;
  done: boolean;
  doneVisitId?: string;
  completedDate?: string;
}

export interface Seed {
  households: Household[];
  beneficiaries: Beneficiary[];
  dueList: DueItem[];
}

const SUNITA_ALIASES = ["sunita", "suneeta", "sunitaa", "सुनीता"];

export function buildSeed(today: string): Seed {
  const households: Household[] = [
    {
      id: "hh-01",
      headName: "Ramesh Kumar",
      headNameHi: "रमेश कुमार",
      ward: 3,
      village: "Rampur",
      phone: "9000000101",
      members: [
        {
          id: "m-0101",
          name: "Sunita Kumari",
          nameHi: "सुनीता कुमारी",
          aliases: [...SUNITA_ALIASES, "sunita kumari"],
          relation: "wife",
          role: "mother",
        },
        {
          id: "nb-0102",
          name: "Baby of Sunita Kumari",
          nameHi: "सुनीता कुमारी का शिशु",
          aliases: [...SUNITA_ALIASES, "sunita kumari"],
          relation: "daughter",
          role: "newborn",
          dob: addDays(today, -7),
          birthWeightKg: 2.4,
          motherId: "m-0101",
        },
      ],
    },
    {
      id: "hh-02",
      headName: "Mahesh Yadav",
      headNameHi: "महेश यादव",
      ward: 5,
      village: "Rampur",
      members: [
        {
          id: "pw-0201",
          name: "Sunita Yadav",
          nameHi: "सुनीता यादव",
          aliases: [...SUNITA_ALIASES, "sunita yadav"],
          relation: "wife",
          role: "pregnant",
          gestationMonthsAtSeed: 7,
        },
      ],
    },
    {
      id: "hh-03",
      headName: "Raju Prasad",
      headNameHi: "राजू प्रसाद",
      ward: 2,
      village: "Rampur",
      members: [
        {
          id: "pw-0301",
          name: "Meena",
          nameHi: "मीना",
          aliases: ["meena", "mina", "meenaa", "मीना"],
          relation: "wife",
          role: "pregnant",
          gestationMonthsAtSeed: 8,
        },
      ],
    },
    {
      id: "hh-04",
      headName: "Suresh Pal",
      headNameHi: "सुरेश पाल",
      ward: 1,
      village: "Rampur",
      members: [
        {
          id: "m-0401",
          name: "Pooja Pal",
          nameHi: "पूजा पाल",
          aliases: ["pooja", "puja", "पूजा"],
          relation: "wife",
          role: "mother",
        },
        {
          id: "nb-0402",
          name: "Baby of Pooja Pal",
          nameHi: "पूजा पाल का शिशु",
          aliases: ["pooja", "puja", "पूजा", "pooja pal"],
          relation: "son",
          role: "newborn",
          dob: addDays(today, -3),
          birthWeightKg: 2.9,
          motherId: "m-0401",
        },
      ],
    },
    {
      id: "hh-05",
      headName: "Dinesh Verma",
      headNameHi: "दिनेश वर्मा",
      ward: 4,
      village: "Rampur",
      members: [
        {
          id: "m-0501",
          name: "Rekha Verma",
          nameHi: "रेखा वर्मा",
          aliases: ["rekha", "rekhaa", "रेखा"],
          relation: "wife",
          role: "mother",
        },
        {
          id: "nb-0502",
          name: "Baby of Rekha Verma",
          nameHi: "रेखा वर्मा का शिशु",
          aliases: ["rekha", "rekhaa", "रेखा", "rekha verma"],
          relation: "daughter",
          role: "newborn",
          dob: addDays(today, -20),
          birthWeightKg: 3.1,
          motherId: "m-0501",
        },
      ],
    },
    {
      id: "hh-06",
      headName: "Ramprasad Singh",
      headNameHi: "रामप्रसाद सिंह",
      ward: 1,
      village: "Rampur",
      members: [
        { id: "o-0601", name: "Ramprasad Singh", aliases: ["ramprasad"], relation: "self", role: "other" },
      ],
    },
    {
      id: "hh-07",
      headName: "Shanti Devi",
      headNameHi: "शांति देवी",
      ward: 2,
      village: "Rampur",
      members: [{ id: "o-0701", name: "Shanti Devi", aliases: ["shanti"], relation: "self", role: "other" }],
    },
    {
      id: "hh-08",
      headName: "Mohan Lal",
      headNameHi: "मोहन लाल",
      ward: 4,
      village: "Rampur",
      members: [{ id: "o-0801", name: "Mohan Lal", aliases: ["mohan"], relation: "self", role: "other" }],
    },
  ];
  const beneficiaries = flattenBeneficiaries(households);
  const dueList: DueItem[] = beneficiaries
    .filter((b) => b.role === "newborn" || b.role === "pregnant")
    .map((b) => ({
      id: `due-${b.id}-${today}`,
      date: today,
      beneficiaryId: b.id,
      type: b.role === "newborn" ? ("HBNC" as const) : ("ANC" as const),
      labelHi: b.labelHi,
      done: false,
    }));
  return { households, beneficiaries, dueList };
}

export function flattenBeneficiaries(households: Household[]): Beneficiary[] {
  const out: Beneficiary[] = [];
  for (const h of households) {
    for (const m of h.members) {
      if (m.role !== "newborn" && m.role !== "pregnant") continue;
      const mother = m.motherId ? h.members.find((x) => x.id === m.motherId) : undefined;
      const personHi = mother?.nameHi ?? m.nameHi ?? m.name;
      out.push({
        id: m.id,
        householdId: h.id,
        role: m.role,
        displayName: m.name,
        displayNameHi: m.nameHi ?? m.name,
        labelHi: `${personHi}${m.role === "newborn" ? " (नवजात)" : " (गर्भवती)"} – वार्ड ${h.ward}`,
        aliases: m.aliases,
        ward: h.ward,
        village: h.village,
        motherName: mother?.name,
        motherNameHi: mother?.nameHi,
        dob: m.dob,
        birthWeightKg: m.birthWeightKg,
        gestationMonthsAtSeed: m.gestationMonthsAtSeed,
        nextDueType: m.role === "newborn" ? "HBNC" : "ANC",
      });
    }
  }
  return out;
}

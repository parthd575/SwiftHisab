import type { Component } from 'vue';
import {
  Apple, Baby, BatteryCharging, Bean, Bubbles, CakeSlice, Candy, Carrot, Coffee, Cog, Cookie, CookingPot, Croissant, CupSoda, Disc3, Drumstick, Droplets, EggFried, Fish, Flame, Fuel, GlassWater,
  Hamburger, IceCreamCone, Lightbulb, Milk, NotebookPen, Nut, Package, Pizza, Popcorn, Salad, Sandwich, SoapDispenserDroplet, Soup, SprayCan, Utensils, WashingMachine, Wheat, Wrench,
} from 'lucide-vue-next';

/** Products have no photos, so the picture comes from the name: first match wins, then the category's name, then the kind of item. */
const RULES: [RegExp, Component][] = [
  [/pizza/, Pizza], [/burger|vada ?pav/, Hamburger], [/sandwich|toast|\broll\b|wrap|frankie/, Sandwich], [/\begg|omelet|anda/, EggFried], [/chicken|mutton|wings|murg/, Drumstick], [/\bfish|prawn/, Fish],
  [/ice ?cream|kulfi|sundae/, IceCreamCone], [/cake|pastry|brownie|dessert|sweet|mithai|jamun/, CakeSlice], [/cold coffee|shake|\blassi|soda|cola|juice|mojito|mocktail|soft drink|frooti/, CupSoda], [/coffee|\btea\b|chai/, Coffee],
  [/noodle|maggi|soup|pasta|chowmein/, Soup], [/tikka|tandoor|kebab|kabab|grill/, Flame], [/salad|raita/, Salad], [/popcorn|\bcorn\b|chips|lays|kurkure|namkeen|sev\b|wafer|snack/, Popcorn],
  [/biscuit|cookie|parle|oreo|rusk/, Cookie], [/chocolate|candy|toffee|sugar|jaggery|khand|gud\b/, Candy], [/khichdi|bhaji|curry|biryani|pulao|thali|sabzi|masala dosa|dosa|idli|\bmains?\b/, CookingPot],
  [/milk|paneer|butter|ghee|curd|dahi|cheese|dairy|amul|chaas/, Milk], [/\bda+l\b|chana|rajma|moong|bean|pulses/, Bean], [/rice|atta|flour|wheat|maida|poha|grain|besan|rava/, Wheat], [/bread|\bpav\b|naan|roti|paratha|bakery/, Croissant],
  [/almond|cashew|kaju|badam|peanut|dry ?fruit/, Nut], [/apple|fruit|mango|banana|orange/, Apple], [/vegetable|potato|onion|tomato|carrot|gobi/, Carrot],
  [/hand ?wash|shampoo|sanitiz|lotion/, SoapDispenserDroplet], [/detergent|surf|ariel|tide|washing|laundry/, WashingMachine], [/soap|toothpaste|colgate|personal/, Bubbles], [/cleaner|harpic|spray|phenyl|home ?care|freshener/, SprayCan],
  [/diaper|baby/, Baby], [/\bpen\b|pencil|notebook|stationery/, NotebookPen], [/battery/, BatteryCharging], [/bulb|\bled\b|headlight|lamp/, Lightbulb], [/tyre|tire|wheel|brake|disc|clutch/, Disc3], [/petrol|diesel|fuel/, Fuel],
  [/\boil\b|coolant|lubricant|wash/, Droplets], [/water|bisleri/, GlassWater], [/drink|beverage/, CupSoda], [/starter/, Utensils], [/service|repair|labour|fitting|align/, Wrench],
];
const KIND: Record<string, Component> = { dish: Utensils, product: Package, service: Wrench, part: Cog };
const find = (s?: string | null) => (s ? RULES.find(([r]) => r.test(s.toLowerCase()))?.[1] : undefined);

export const pictogram = (name: string, category?: string | null, kind = 'product'): Component => find(name) ?? find(category) ?? KIND[kind] ?? Package;

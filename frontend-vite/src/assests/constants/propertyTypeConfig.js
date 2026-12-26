//constants/propertyTypeConfig.js -- used for the MainSeachBar for the propertyType pill menu dropdown

// constants/propertyTypeConfig.js
import {
  Building,
  House,
  LandPlot,
  Store,
  Briefcase,
  Warehouse,
  Factory,
  Trees,
} from "lucide-react";

// USE IN THE MAINSRACHBAR PILLS
export const PROPERTY_TYPE_CONFIG = [
  {
    group: "Residential",
    key: "residential",
    target: "propertyType",
    items: [
      { label: "Flats / Apartments", value: "Flats/Apartments", icon: Building },
      { label: "Villa", value: "Villa", icon: House },
      { label: "Plot", value: "Plot", icon: LandPlot },
    ],
  },

  {
    group: "BHK",
    key: "bhk",
    target: "bhk",
    items: [
      // No icon: the tile shows `badge` (the bedroom count) in its icon box
      { label: "1 RK", value: "0", badge: "RK" },
      { label: "1 BHK", value: "1", badge: "1" },
      { label: "2 BHK", value: "2", badge: "2" },
      { label: "3 BHK", value: "3", badge: "3" },
      { label: "4 BHK", value: "4", badge: "4" },
      { label: "5+ BHK", value: "5+", badge: "5+" },
    ],
  },

  {
    group: "Commercial",
    key: "commercial",
    target: "propertyType",
    items: [
      { label: "Shop / Showroom", value: "Shop/Showroom", icon: Store },
      { label: "Office Space", value: "Office Space", icon: Briefcase },
      {
        label: "Industrial Warehouse / Godown",
        value: "Industrial Warehouse/Godown",
        icon: Warehouse,
      },
      {
        label: "Industrial Building",
        value: "Industrial Building",
        icon: Factory,
      },
      { label: "Commercial Land", value: "Commercial Land", icon: Trees },
    ],
  },
];

 
//this is for the active filters in the Properties results page
//src/assests/constants/propertyTypeConfig.js
export const FILTER_LABELS = {
  city: "City",
  locality: "Location",

  propertyType: "Property Type",
  bhk: "BHK",

  furnishing: "Furnishing",
  facing: "Facing",
  parkings: "Parkings",

  possessionStatus: "Possession Status",
  floorLabel: "Floor",
  amenities: "Amenities",

  bathrooms: "Bathrooms",
  age: "Age",
  developer: "Developer",
  saleType: "Sale type",
  postedWithin: "Posted",
  verified: "Only",
  reraApproved: "Only",
  hasPhotos: "Only",
  featured: "Only",

  listedBy: "Listed by",
  postedBy: "Posted by",
  availableBy: "Available",
  intent: "For",
};


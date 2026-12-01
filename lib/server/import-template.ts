export const TEMPLATE_COLUMNS = [
  "Date",
  "Boiler Code",
  "Operating Hours",
  "Fuel Type Code",
  "Fuel Consumption (kg)",
  "Fuel Heating Value NCV (MJ/kg)",
  "Steam Production (t)",
  "Steam Pressure (bar g)",
  "Feedwater Temperature (degC)",
  "Operating Status",
];

export const COLUMN_TO_PARAM: Record<string, string> = {
  "Operating Hours": "operating_hours",
  "Fuel Type Code": "fuel_type",
  "Fuel Consumption (kg)": "fuel_consumption",
  "Fuel Heating Value NCV (MJ/kg)": "fuel_heating_value",
  "Steam Production (t)": "steam_production",
  "Steam Pressure (bar g)": "steam_pressure",
  "Feedwater Temperature (degC)": "feedwater_temperature",
  "Operating Status": "operating_status",
};

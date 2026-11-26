export function areaDisplayName(areaName: string, buildingName: string) {
  return areaName === buildingName ? "Other / general area" : areaName;
}

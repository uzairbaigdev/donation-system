import { connection } from "next/server";
import PageHeading from "@/components/dashboard/page-heading";
import BoxRegistrationForm from "@/components/dashboard/box-registration-form";
import RecordExplorer from "@/components/dashboard/record-explorer";
import { getDashboardRecords } from "@/lib/dashboard-data";
import { getDonationBoxPageData } from "@/lib/donation-boxes";
import { getManagerSession } from "../../admin/admin-data";

export default async function CityManagerDonationBoxesPage() {
  await connection();
  const session = await getManagerSession();
  if (!session.cityId) return <PageHeading eyebrow="Branch Admin workspace" title="Donation Boxes" description="A city assignment is required to manage donation boxes."/>;
  const [{ cities }, data] = await Promise.all([
    getDashboardRecords(["cities"] as const), getDonationBoxPageData(session.cityId, null),
  ]);
  const cityOptions = cities.filter((city) => city.city_id === session.cityId);
  const cityName = cityOptions[0]?.city_name ?? "Assigned city";
  return <>
    <PageHeading eyebrow={`${cityName} · Box management`} title="Donation Boxes" description={`Register and manage donation boxes across ${cityName}.`}/>
    <BoxRegistrationForm fixedCityId={session.cityId} cities={cityOptions} {...data}/>
    <RecordExplorer title="City donation box register" description={`All boxes in ${cityName}, across every branch.`} records={data.boxes} columns={[{key:"box_id",label:"Box ID"},{key:"qr_code",label:"QR code"},{key:"area",label:"Area"},{key:"location_type",label:"Location type"},{key:"box_status",label:"Status"},{key:"last_verified_date",label:"Last checked"}]} statusKey="box_status" dateKey="installation_date" cities={cityOptions} allowBoxStatusChange/>
  </>;
}

"use client";
type Props={};
export default function ReportExport(){
 return <div className="report-export-actions no-print"><button className="primary-button" type="button" onClick={()=>window.print()}>Export PDF</button></div>;
}

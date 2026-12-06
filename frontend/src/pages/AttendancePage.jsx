import {
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  CalendarDays,
  LoaderCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { getParentChildAttendanceApi } from "../api/attendance.api";
import "./workflow.css";
import { useOutletContext } from "react-router-dom";
import { Card, SectionIntro } from "../components/common/UI";
import PrincipalAttendanceQr from "../components/attendance/PrincipalAttendanceQr";
import StudentAttendanceScanner from "../components/attendance/StudentAttendanceScanner";

function ParentAttendanceCard({ report }) {
  const [page, setPage] = useState(1);
  const pageSize = 5;
  const days = report.days || [];
  const totalPages = Math.ceil(days.length / pageSize);
  const visibleDays = days.slice((page - 1) * pageSize, page * pageSize);
  return (
    <Card title={report.student.name + " · Attendance"}>
      <div className="parent-attendance-summary">
        <div className="parent-attendance-percent">
          {report.percentage === null ? "—" : report.percentage + "%"}
          <small>Attendance</small>
        </div>
        <div className="parent-attendance-counts">
          <div>
            <strong>{report.present}</strong>
            <span>Present</span>
          </div>
          <div>
            <strong>{report.absent}</strong>
            <span>Absent</span>
          </div>
          <div>
            <strong>{report.totalSessions}</strong>
            <span>Sessions</span>
          </div>
        </div>
      </div>
      {report.today && (
        <div
          className={
            "parent-attendance-today " +
            (report.today.present ? "present" : "absent")
          }
        >
          <CalendarDays size={16} />
          <span>Today</span>
          <strong>{report.today.present ? "Present" : "Absent"}</strong>
        </div>
      )}
      {days.length ? (
        <div className="parent-attendance-history">
          <h3>
            Session history <span>{days.length} records</span>
          </h3>
          {visibleDays.map((day) => (
            <div className="parent-attendance-day" key={day.date}>
              <span>
                {new Date(day.date + "T00:00:00").toLocaleDateString("en-IN", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </span>
              <strong className={day.present ? "present" : "absent"}>
                {day.present ? (
                  <CheckCircle2 size={15} />
                ) : (
                  <XCircle size={15} />
                )}{" "}
                {day.present ? "Present" : "Absent"}
              </strong>
              {day.markedAt && (
                <small>
                  {new Date(day.markedAt).toLocaleTimeString("en-IN", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </small>
              )}
            </div>
          ))}
          {totalPages > 1 && (
            <div className="attendance-pagination">
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <span>
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page === totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="workflow-empty parent-attendance-empty">
          <strong>No attendance sessions recorded yet</strong>
          <span>
            Attendance will appear here once the school records sessions.
          </span>
        </div>
      )}
    </Card>
  );
}

function ParentAttendance() {
  const { token, user } = useAuth();
  const children = user?.children || [];
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    if (!token) {
      setLoading(false);
      return;
    }
    if (!children.length) {
      setReports([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    Promise.all(
      children.map((child) => getParentChildAttendanceApi(token, child.id)),
    )
      .then((results) => {
        if (active) setReports(results);
      })
      .catch((err) => {
        if (active)
          setError(err.message || "Unable to load attendance records.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, children.map((child) => child.id).join(",")]);

  if (loading)
    return (
      <>
        <SectionIntro
          eyebrow="ATTENDANCE"
          title="Attendance"
          text="Your child's attendance record."
        />
        <Card title="Attendance records">
          <div className="workflow-empty">
            <LoaderCircle size={24} className="spin" />
            <strong>Loading attendance…</strong>
          </div>
        </Card>
      </>
    );
  if (error)
    return (
      <>
        <SectionIntro
          eyebrow="ATTENDANCE"
          title="Attendance"
          text="Your child's attendance record."
        />
        <Card title="Attendance records">
          <div className="workflow-empty">
            <ClipboardCheck size={26} />
            <strong>Unable to load attendance</strong>
            <span>{error}</span>
          </div>
        </Card>
      </>
    );
  if (!children.length)
    return (
      <>
        <SectionIntro
          eyebrow="ATTENDANCE"
          title="Attendance"
          text="Attendance records are shown for students linked to your parent account."
        />
        <Card title="Attendance records">
          <div className="workflow-empty">
            <ClipboardCheck size={26} />
            <strong>No children linked to your account</strong>
            <span>
              Ask the school to link your parent account with your child.
            </span>
          </div>
        </Card>
      </>
    );

  return (
    <>
      <SectionIntro
        eyebrow="ATTENDANCE"
        title="Attendance"
        text="View attendance and session history for your linked children."
      />
      {reports.map((report) => (
        <ParentAttendanceCard report={report} key={report.student.id} />
      ))}
    </>
  );
}

export default function AttendancePage() {
  const { role } = useOutletContext();
  if (role === "principal") return <PrincipalAttendanceQr />;
  if (role === "student") return <StudentAttendanceScanner />;
  if (role === "parent") return <ParentAttendance />;
  return (
    <>
      <SectionIntro
        eyebrow="ATTENDANCE"
        title={role === "teacher" ? "My attendance" : "Attendance"}
        text="Attendance records are shown only when they exist in the school attendance system."
      />
      <Card title="Attendance records">
        <div className="workflow-empty">
          <ClipboardCheck size={28} />
          <strong>No attendance records available</strong>
          <span>
            This page no longer displays sample student names or fabricated
            attendance percentages. Student attendance is currently recorded
            through the principal’s active QR session; teacher attendance
            records have not yet been configured.
          </span>
        </div>
      </Card>
    </>
  );
}

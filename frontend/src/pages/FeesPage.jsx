import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  CreditCard,
  Edit3,
  IndianRupee,
  LoaderCircle,
  Plus,
  ReceiptText,
  Users,
  X,
} from "lucide-react";
import { useOutletContext } from "react-router-dom";
import { Card, Stat } from "../components/common/UI";
import { useAuth } from "../context/AuthContext";
import {
  listStudentFeesApi,
  listParentStudentFeesApi,
  saveStudentFeeApi,
} from "../api/fees.api";
import { listClassDivisionsApi } from "../api/classes.api";

const ACADEMIC_YEAR = "2026-27";

const methods = {
  cash: "Cash",
  upi: "UPI",
  bank: "Bank transfer",
  card: "Card",
  other: "Other",
};

const money = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

const dateValue = (value) =>
  value
    ? new Date(value).toISOString().slice(0, 10)
    : new Date().toISOString().slice(0, 10);

const newInstallment = () => ({
  amount: "",
  paidOn: dateValue(),
  method: "cash",
  reference: "",
  note: "",
});

export default function FeesPage() {
  const { role, search } = useOutletContext();
  const { token } = useAuth();

  const principal = role === "principal";
  const parent = role === "parent";

  const [records, setRecords] = useState([]);
  const [parentFees, setParentFees] = useState([]);
  const [classDivisions, setClassDivisions] = useState([]);
  const [classFilter, setClassFilter] = useState("");

  const [loading, setLoading] = useState(principal || parent);
  const [error, setError] = useState("");

  const [selected, setSelected] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    totalFee: "",
    academicYear: ACADEMIC_YEAR,
    notes: "",
    installments: [],
  });

  // Load fee records
  const load = async () => {
    if (!token || (!principal && !parent)) return;

    setLoading(true);
    setError("");

    try {
      const result = principal
        ? await listStudentFeesApi(token, ACADEMIC_YEAR)
        : await listParentStudentFeesApi(token, ACADEMIC_YEAR);

      if (principal) {
        setRecords(result.fees || []);
      } else {
        setParentFees(result.fees || []);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [token, principal, parent]);

  // Load class divisions for principal filtering
  useEffect(() => {
    if (token && principal) {
      listClassDivisionsApi(token)
        .then((result) =>
          setClassDivisions(
            (result.classes || []).filter((item) => item.active),
          ),
        )
        .catch((err) => setError(err.message));
    }
  }, [token, principal]);

  // Filter principal fee records
  const visible = useMemo(() => {
    const q = (search || "").toLowerCase().trim();

    return records.filter(
      (record) =>
        (!classFilter || record.student.classDivisionId === classFilter) &&
        `${record.student.name} ${record.student.className || ""} ${record.status}`
          .toLowerCase()
          .includes(q),
    );
  }, [records, search, classFilter]);

  // Principal fee totals
  const totals = useMemo(
    () => ({
      total: records.reduce(
        (sum, record) => sum + Number(record.totalFee || 0),
        0,
      ),
      paid: records.reduce(
        (sum, record) => sum + Number(record.paidAmount || 0),
        0,
      ),
      pending: records.reduce(
        (sum, record) => sum + Number(record.pendingAmount || 0),
        0,
      ),
      paidStudents: records.filter((record) => record.status === "Paid").length,
    }),
    [records],
  );

  // Open fee editor
  const openEditor = (record) => {
    setError("");
    setSelected(record);

    setForm({
      totalFee: record.totalFee || "",
      academicYear: record.academicYear || ACADEMIC_YEAR,
      notes: record.notes || "",
      installments: (record.installments || []).map((item) => ({
        amount: item.amount,
        paidOn: dateValue(item.paidOn),
        method: item.method || "cash",
        reference: item.reference || "",
        note: item.note || "",
      })),
    });
  };

  // Calculate installment totals
  const paid = form.installments.reduce(
    (sum, installment) => sum + Number(installment.amount || 0),
    0,
  );

  const balance = Math.max(Number(form.totalFee || 0) - paid, 0);

  // Update an installment field
  const updateInstallment = (index, field, value) => {
    setForm((current) => ({
      ...current,
      installments: current.installments.map((item, i) =>
        i === index ? { ...item, [field]: value } : item,
      ),
    }));
  };

  // Save fee record
  const save = async (event) => {
    event.preventDefault();

    setSaving(true);
    setError("");

    try {
      await saveStudentFeeApi(token, selected.student.id, {
        academicYear: form.academicYear,
        totalFee: Number(form.totalFee),
        installments: form.installments.map((item) => ({
          ...item,
          amount: Number(item.amount),
        })),
        notes: form.notes,
      });

      setSelected(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  // Parent dashboard
  if (!principal) {
    const parentTotal = parentFees.reduce(
      (sum, fee) => sum + Number(fee.totalFee || 0),
      0,
    );

    const parentPaid = parentFees.reduce(
      (sum, fee) => sum + Number(fee.paidAmount || 0),
      0,
    );

    const parentPending = parentFees.reduce(
      (sum, fee) => sum + Number(fee.pendingAmount || 0),
      0,
    );

    return (
      <>
        {error && (
          <div className="profile-message error fees-error">{error}</div>
        )}

        <div className="fee-summary-grid parent-fee-summary">
          <Stat
            icon={CreditCard}
            label="Total fees"
            value={money(parentTotal)}
            detail="Linked children · 2026–27"
          />

          <Stat
            icon={CheckCircle2}
            label="Total paid"
            value={money(parentPaid)}
            detail="All recorded installments"
          />

          <Stat
            icon={IndianRupee}
            label="Remaining"
            value={money(parentPending)}
            detail="Balance still due"
          />

          <Stat
            icon={ReceiptText}
            label="Installments"
            value={parentFees.reduce(
              (sum, fee) => sum + (fee.installmentCount || 0),
              0,
            )}
            detail="Payments recorded"
          />
        </div>

        {loading ? (
          <Card title="Fee details">
            <div className="fee-state">
              <LoaderCircle size={18} className="spin" />
              Loading your child's fee details…
            </div>
          </Card>
        ) : parentFees.length ? (
          parentFees.map((fee) => (
            <Card
              title={`Fee details · ${fee.student.name}`}
              key={fee.student.id}
            >
              <div className="parent-fee-record">
                <div className="parent-fee-student">
                  <strong>{fee.student.name}</strong>

                  <span>
                    {fee.student.className || "Class not assigned"}
                    {" · "}
                    {fee.academicYear}
                  </span>
                </div>

                <div className="parent-fee-values">
                  <div>
                    <span>Total fee</span>
                    <strong>{money(fee.totalFee)}</strong>
                  </div>

                  <div>
                    <span>Paid</span>
                    <strong className="fee-paid">
                      {money(fee.paidAmount)}
                    </strong>
                  </div>

                  <div>
                    <span>Remaining</span>
                    <strong className="fee-balance">
                      {money(fee.pendingAmount)}
                    </strong>
                  </div>

                  <div>
                    <span>Status</span>
                    <strong>{fee.status}</strong>
                  </div>
                </div>

                <section className="parent-installments">
                  <h3>
                    Payment history
                    <span>
                      {fee.installmentCount} installment
                      {fee.installmentCount === 1 ? "" : "s"}
                    </span>
                  </h3>

                  {fee.installments?.length ? (
                    <div className="parent-installment-list">
                      {fee.installments
                        .slice()
                        .sort((a, b) => new Date(b.paidOn) - new Date(a.paidOn))
                        .map((item, index) => (
                          <div
                            className="parent-installment-row"
                            key={item.id || index}
                          >
                            <div className="parent-installment-icon">
                              <CheckCircle2 size={16} />
                            </div>

                            <div className="parent-installment-info">
                              <strong>{money(item.amount)}</strong>

                              <span>
                                {new Date(item.paidOn).toLocaleDateString(
                                  "en-IN",
                                  {
                                    day: "numeric",
                                    month: "short",
                                    year: "numeric",
                                  },
                                )}
                                {" · "}
                                {methods[item.method] || item.method}
                              </span>

                              {item.reference && (
                                <small>Reference: {item.reference}</small>
                              )}

                              {item.note && <small>{item.note}</small>}
                            </div>
                          </div>
                        ))}
                    </div>
                  ) : (
                    <div className="fee-state parent-no-payment">
                      No installments have been recorded yet.
                    </div>
                  )}

                  {fee.notes && (
                    <p className="parent-fee-notes">
                      <b>Note:</b> {fee.notes}
                    </p>
                  )}
                </section>
              </div>
            </Card>
          ))
        ) : (
          <Card title="Fee details">
            <div className="fee-state">
              No linked children found for this parent account.
            </div>
          </Card>
        )}
      </>
    );
  }

  // Principal dashboard
  return (
    <>
      <div className="fee-summary-grid">
        <Stat
          icon={CreditCard}
          label="Total fees"
          value={money(totals.total)}
          detail="Current academic year"
        />

        <Stat
          icon={CheckCircle2}
          label="Collected"
          value={money(totals.paid)}
          detail={`${totals.paidStudents} students fully paid`}
        />

        <Stat
          icon={IndianRupee}
          label="Pending"
          value={money(totals.pending)}
          detail="Amount still due"
        />

        <Stat
          icon={Users}
          label="Students"
          value={String(records.length)}
          detail="Fee records"
        />
      </div>

      {error && !selected && (
        <div className="profile-message error fees-error">{error}</div>
      )}

      <Card title="Student fee records">
        <div className="fee-filter-row">
          <label>
            Class / Division
            <select
              value={classFilter}
              onChange={(event) => setClassFilter(event.target.value)}
            >
              <option value="">All configured classes</option>

              {classDivisions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.displayName}
                </option>
              ))}
            </select>
          </label>
        </div>

        {loading ? (
          <div className="fee-state">
            <LoaderCircle size={18} className="spin" />
            Loading student fee records...
          </div>
        ) : visible.length ? (
          <div className="fee-table">
            <div className="fee-table-row fee-table-head">
              <span>Student</span>
              <span>Total</span>
              <span>Paid</span>
              <span>Installments</span>
              <span>Balance</span>
              <span>Status</span>
              <span />
            </div>

            {visible.map((record) => (
              <div className="fee-table-row" key={record.student.id}>
                <span className="fee-student">
                  {record.student.avatarUrl ? (
                    <img
                      src={record.student.avatarUrl}
                      className="avatar avatar-image"
                      alt=""
                    />
                  ) : (
                    <span className="avatar green">
                      {record.student.name[0]}
                    </span>
                  )}

                  <span>
                    <b>{record.student.name}</b>

                    <small>
                      {record.student.className ||
                        record.student.email ||
                        "Student"}
                    </small>
                  </span>
                </span>

                <strong>{money(record.totalFee)}</strong>

                <strong>{money(record.paidAmount)}</strong>

                <span>{record.installmentCount}</span>

                <strong
                  className={record.pendingAmount ? "fee-balance" : "fee-paid"}
                >
                  {money(record.pendingAmount)}
                </strong>

                <span
                  className={`pill ${
                    record.status === "Paid"
                      ? "success"
                      : record.status === "Partially paid"
                        ? "warning"
                        : "danger"
                  }`}
                >
                  {record.status}
                </span>

                <button
                  className="fee-edit-button"
                  onClick={() => openEditor(record)}
                >
                  <Edit3 size={14} />
                  Edit
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="fee-state">No students found.</div>
        )}
      </Card>

      {/* Fee editing modal */}
      {selected && (
        <div
          className="fee-modal-backdrop"
          onMouseDown={() => !saving && setSelected(null)}
        >
          <div
            className="fee-modal"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="fee-modal-head">
              <div>
                <span className="eyebrow">PAYMENT RECORD</span>

                <h3>{selected.student.name}</h3>

                <p>Enter the annual fee and record each payment installment.</p>
              </div>

              <button
                className="modal-close"
                onClick={() => !saving && setSelected(null)}
              >
                <X size={18} />
              </button>
            </div>

            <form className="fee-form" onSubmit={save}>
              <div className="fee-form-summary">
                <div>
                  <span>Total fee</span>
                  <strong>{money(form.totalFee)}</strong>
                </div>

                <div>
                  <span>Paid</span>
                  <strong>{money(paid)}</strong>
                </div>

                <div>
                  <span>Balance</span>
                  <strong>{money(balance)}</strong>
                </div>

                <div>
                  <span>Installments</span>
                  <strong>{form.installments.length}</strong>
                </div>
              </div>

              <div className="fee-form-grid">
                <label>
                  Total annual fee
                  <input
                    type="number"
                    min="0"
                    value={form.totalFee}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        totalFee: event.target.value,
                      })
                    }
                    required
                  />
                </label>

                <label>
                  Academic year
                  <input
                    value={form.academicYear}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        academicYear: event.target.value,
                      })
                    }
                    required
                  />
                </label>
              </div>

              <div className="fee-installment-head">
                <div>
                  <strong>Payment installments</strong>

                  <span>
                    Each payment is saved separately with date and method.
                  </span>
                </div>

                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    setForm((current) => ({
                      ...current,
                      installments: [...current.installments, newInstallment()],
                    }))
                  }
                >
                  <Plus size={14} />
                  Add installment
                </button>
              </div>

              {form.installments.map((item, index) => (
                <div className="fee-installment" key={index}>
                  <div className="fee-installment-number">{index + 1}</div>

                  <div className="fee-installment-fields">
                    <label>
                      Amount
                      <input
                        type="number"
                        min="1"
                        value={item.amount}
                        onChange={(event) =>
                          updateInstallment(index, "amount", event.target.value)
                        }
                        required
                      />
                    </label>

                    <label>
                      Paid on
                      <input
                        type="date"
                        value={item.paidOn}
                        onChange={(event) =>
                          updateInstallment(index, "paidOn", event.target.value)
                        }
                        required
                      />
                    </label>

                    <label>
                      Method
                      <select
                        value={item.method}
                        onChange={(event) =>
                          updateInstallment(index, "method", event.target.value)
                        }
                      >
                        {Object.entries(methods).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label>
                      Reference
                      <input
                        value={item.reference}
                        onChange={(event) =>
                          updateInstallment(
                            index,
                            "reference",
                            event.target.value,
                          )
                        }
                        placeholder="Optional transaction ID"
                      />
                    </label>

                    <label className="fee-wide-field">
                      Note
                      <input
                        value={item.note}
                        onChange={(event) =>
                          updateInstallment(index, "note", event.target.value)
                        }
                        placeholder="Optional"
                      />
                    </label>
                  </div>

                  <button
                    type="button"
                    className="fee-delete-installment"
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        installments: current.installments.filter(
                          (_, i) => i !== index,
                        ),
                      }))
                    }
                  >
                    <ReceiptText size={14} />
                  </button>
                </div>
              ))}

              {!form.installments.length && (
                <div className="fee-no-installments">
                  <ReceiptText size={18} />
                  No payment recorded yet.
                </div>
              )}

              <label>
                Notes
                <textarea
                  rows="3"
                  value={form.notes}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      notes: event.target.value,
                    })
                  }
                  placeholder="Concession, scholarship, agreement or other fee note..."
                />
              </label>

              {error && <div className="profile-message error">{error}</div>}

              <div className="fee-modal-actions">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => !saving && setSelected(null)}
                >
                  Cancel
                </button>

                <button className="primary" disabled={saving}>
                  {saving && <LoaderCircle size={15} className="spin" />}

                  {saving ? "Saving..." : "Save payment record"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

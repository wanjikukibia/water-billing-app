import React, { useState, useEffect } from "react";
import {
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  deleteDoc,
  doc,
  updateDoc,
} from "firebase/firestore";
import { db } from "./firebase";
import { FaWhatsapp } from "react-icons/fa";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";

const App = () => {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [previous, setPrevious] = useState("");
  const [current, setCurrent] = useState("");
  const [billingMonth, setBillingMonth] = useState("");
  const [filteredBills, setFilteredBills] = useState([]);
  const [allBills, setAllBills] = useState([]);
  const [selectedMonth, setSelectedMonth] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editPrevious, setEditPrevious] = useState("");
  const [editCurrent, setEditCurrent] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortOption, setSortOption] = useState("latest");
  const [selectedBills, setSelectedBills] = useState([]);
  const [selectAll, setSelectAll] = useState(false);
  const [filterPaid, setFilterPaid] = useState("all"); // New: filter (all/paid/unpaid)

  const ratePerUnit = 125;

  const normalizePhone = (raw) => {
    let digits = String(raw || "").replace(/\D/g, "");
    if (!digits) return "";
    if (digits.startsWith("254")) return digits;
    if (digits.startsWith("0")) return "254" + digits.slice(1);
    if (digits.startsWith("7")) return "254" + digits;
    if (digits.length === 9) return "254" + digits;
    return digits;
  };

  const buildWhatsAppMessage = (bill) => {
    return `Hello ${bill.name}, Previous readings ${bill.previous} current readings ${bill.current} total unit ${bill.units} × ${ratePerUnit} = ${bill.amount}`;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name || !phone || !previous || !current || !billingMonth) {
      alert("Please fill all fields including the billing month");
      return;
    }

    if (Number(current) < Number(previous)) {
      alert("Current reading cannot be less than previous reading");
      return;
    }

    const unitsUsed = Number(current) - Number(previous);
    const amount = unitsUsed * ratePerUnit;

    try {
      await addDoc(collection(db, "bills"), {
        name,
        phone,
        previous: Number(previous),
        current: Number(current),
        units: unitsUsed,
        amount,
        billingMonth,
        paid: false, // New: default unpaid
        createdAt: new Date(),
      });

      setName("");
      setPhone("");
      setPrevious("");
      setCurrent("");
      setBillingMonth("");
      fetchBills();
    } catch (error) {
      console.error("Error adding bill:", error);
    }
  };

  const fetchBills = async () => {
    const billsSnapshot = await getDocs(
      query(collection(db, "bills"), orderBy("createdAt", "desc"))
    );
    const all = billsSnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
    setAllBills(all);

    const uniqueBillsMap = new Map();
    for (const bill of all) {
      if (selectedMonth && bill.billingMonth !== selectedMonth) continue;

      // New filter: paid/unpaid
      if (filterPaid === "paid" && !bill.paid) continue;
      if (filterPaid === "unpaid" && bill.paid) continue;

      if (!uniqueBillsMap.has(bill.name)) {
        uniqueBillsMap.set(bill.name, bill);
      }
    }

    let filtered = Array.from(uniqueBillsMap.values());

    if (searchQuery) {
      filtered = filtered.filter((bill) =>
        bill.name.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    if (sortOption === "units") {
      filtered.sort((a, b) => b.units - a.units);
    } else if (sortOption === "amount") {
      filtered.sort((a, b) => b.amount - a.amount);
    } else {
      filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    setFilteredBills(filtered);
  };

  const handleDelete = async (id) => {
    if (window.confirm("Are you sure you want to delete this bill?")) {
      await deleteDoc(doc(db, "bills", id));
      fetchBills();
    }
  };

  const handleExport = () => {
    const dataToExport = filteredBills.map((bill) => ({
      Name: bill.name,
      Phone: bill.phone,
      Previous: bill.previous,
      Current: bill.current,
      Units: bill.units,
      Amount: bill.amount,
      BillingMonth: bill.billingMonth,
      Paid: bill.paid ? "Yes" : "No",
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Bills");

    const blob = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
    saveAs(new Blob([blob], { type: "application/octet-stream" }), "Tenant_Bills.xlsx");
  };

  const startEditing = (bill) => {
    setEditingId(bill.id);
    setEditPrevious(bill.previous);
    setEditCurrent(bill.current);
    setEditPhone(bill.phone);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditPrevious("");
    setEditCurrent("");
    setEditPhone("");
  };

  const saveEdit = async (id, name) => {
    if (Number(editCurrent) < Number(editPrevious)) {
      alert("Current reading cannot be less than previous reading");
      return;
    }

    const newUnits = Number(editCurrent) - Number(editPrevious);
    const newAmount = newUnits * ratePerUnit;

    await updateDoc(doc(db, "bills", id), {
      previous: Number(editPrevious),
      current: Number(editCurrent),
      units: newUnits,
      amount: newAmount,
      phone: editPhone,
      name,
    });
    cancelEditing();
    fetchBills();
  };

  // Mark as paid/unpaid
  const togglePaid = async (bill) => {
    await updateDoc(doc(db, "bills", bill.id), { paid: !bill.paid });
    fetchBills();
  };

  const toggleSelect = (id) => {
    setSelectedBills((prev) =>
      prev.includes(id) ? prev.filter((billId) => billId !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (selectAll) {
      setSelectedBills([]);
    } else {
      setSelectedBills(filteredBills.map((bill) => bill.id));
    }
    setSelectAll(!selectAll);
  };

  const sendBulkWhatsApp = async () => {
    const selected = filteredBills.filter((bill) => selectedBills.includes(bill.id));
    if (selected.length === 0) {
      alert("Please select at least one tenant");
      return;
    }

    const proceed = window.confirm(
      `Open WhatsApp chats for ${selected.length} tenant(s)? Allow pop-ups.`
    );
    if (!proceed) return;

    for (let i = 0; i < selected.length; i++) {
      const bill = selected[i];
      const phone = normalizePhone(bill.phone);
      if (phone) {
        const message = buildWhatsAppMessage(bill);
        const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
        window.open(url, "_blank");
        await new Promise((res) => setTimeout(res, 1000));
      }
    }
  };

  const handleNameChange = (e) => {
    const value = e.target.value;
    setName(value);

    const match = allBills.find(
      (bill) => bill.name.toLowerCase() === value.toLowerCase()
    );
    if (match) {
      setPhone(match.phone);
    }
  };

  // --- NEW useEffect TO AUTO-FILL PREVIOUS READING BASED ON LAST MONTH'S CURRENT ---
  useEffect(() => {
    if (!name || !billingMonth) {
      setPrevious(""); // Clear if missing data
      return;
    }

    // Calculate previous month in "YYYY-MM" format
    const [year, month] = billingMonth.split("-");
    let prevYear = Number(year);
    let prevMonth = Number(month) - 1;

    if (prevMonth === 0) {
      prevMonth = 12;
      prevYear = prevYear - 1;
    }

    const prevMonthStr = `${prevYear}-${prevMonth.toString().padStart(2, "0")}`;

    // Find bill from previous month for this tenant
    const prevBill = allBills.find(
      (bill) =>
        bill.name.toLowerCase() === name.toLowerCase() &&
        bill.billingMonth === prevMonthStr
    );

    if (prevBill) {
      setPrevious(prevBill.current.toString());
    } else {
      setPrevious("");
    }
  }, [name, billingMonth, allBills]);

  useEffect(() => {
    fetchBills();
    // eslint-disable-next-line
  }, [selectedMonth, searchQuery, sortOption, filterPaid]);

  return (
    <div style={{ padding: "2rem" }}>
      <h1>Water Billing App</h1>

      <form onSubmit={handleSubmit} style={{ marginBottom: "2rem" }}>
        <input
          placeholder="Tenant Name"
          value={name}
          onChange={handleNameChange}
          required
        />
        <input
          placeholder="Phone Number"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          required
        />
        <input
          placeholder="Previous Reading"
          value={previous}
          onChange={(e) => setPrevious(e.target.value)}
          required
          type="number"
        />
        <input
          placeholder="Current Reading"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          required
          type="number"
        />
        <input
          type="month"
          value={billingMonth}
          onChange={(e) => setBillingMonth(e.target.value)}
          required
        />
        <button type="submit">Add Bill</button>
      </form>

      <div style={{ marginBottom: "1rem" }}>
        <label>Select Month: </label>
        <input
          type="month"
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
        />
        <label style={{ marginLeft: "2rem" }}>Search Tenant: </label>
        <input
          type="text"
          placeholder="e.g. Mary"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <label style={{ marginLeft: "2rem" }}>Sort By: </label>
        <select value={sortOption} onChange={(e) => setSortOption(e.target.value)}>
          <option value="latest">Latest</option>
          <option value="units">Units Used</option>
          <option value="amount">Amount</option>
        </select>
        <label style={{ marginLeft: "2rem" }}>Filter: </label>
        <select value={filterPaid} onChange={(e) => setFilterPaid(e.target.value)}>
          <option value="all">All</option>
          <option value="paid">Paid</option>
          <option value="unpaid">Unpaid</option>
        </select>
        <button onClick={handleExport} style={{ marginLeft: "1rem" }}>
          Export to Excel
        </button>
        <button
          onClick={sendBulkWhatsApp}
          disabled={selectedBills.length === 0}
          style={{
            marginLeft: "1rem",
            backgroundColor: "#25D366",
            color: "white",
          }}
        >
          Send Bulk WhatsApp
        </button>
      </div>

      <h2>Tenant Bills {selectedMonth && `for ${selectedMonth}`}</h2>
      <table border="1" cellPadding="10">
        <thead>
          <tr>
            <th>
              <input type="checkbox" checked={selectAll} onChange={handleSelectAll} />
            </th>
            <th>Name</th>
            <th>Phone</th>
            <th>Previous</th>
            <th>Current</th>
            <th>Units</th>
            <th>Amount</th>
            <th>Month</th>
            <th>Status</th>
            <th>WhatsApp</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {filteredBills.map((bill) => {
            const phoneNorm = normalizePhone(bill.phone);
            const waLink = `https://wa.me/${phoneNorm}?text=${encodeURIComponent(
              buildWhatsAppMessage(bill)
            )}`;

            return (
              <tr
                key={bill.id}
                style={{ backgroundColor: bill.paid ? "#eaffea" : "white" }}
              >
                <td>
                  <input
                    type="checkbox"
                    checked={selectedBills.includes(bill.id)}
                    onChange={() => toggleSelect(bill.id)}
                  />
                </td>
                <td>{bill.name}</td>
                <td>
                  {editingId === bill.id ? (
                    <input
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                    />
                  ) : (
                    bill.phone
                  )}
                </td>
                {editingId === bill.id ? (
                  <>
                    <td>
                      <input
                        value={editPrevious}
                        onChange={(e) => setEditPrevious(e.target.value)}
                        type="number"
                      />
                    </td>
                    <td>
                      <input
                        value={editCurrent}
                        onChange={(e) => setEditCurrent(e.target.value)}
                        type="number"
                      />
                    </td>
                  </>
                ) : (
                  <>
                    <td>{bill.previous}</td>
                    <td>{bill.current}</td>
                  </>
                )}
                <td>{bill.units}</td>
                <td>KES {bill.amount}</td>
                <td>{bill.billingMonth}</td>
                <td>{bill.paid ? "✅ Paid" : "❌ Unpaid"}</td>
                <td>
                  {phoneNorm ? (
                    <a href={waLink} target="_blank" rel="noopener noreferrer">
                      <FaWhatsapp color="green" size={24} />
                    </a>
                  ) : (
                    <span style={{ color: "gray" }}>Invalid phone</span>
                  )}
                </td>
                <td>
                  {editingId === bill.id ? (
                    <>
                      <button onClick={() => saveEdit(bill.id, bill.name)}>Save</button>
                      <button onClick={cancelEditing}>Cancel</button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => startEditing(bill)}>Edit</button>
                      <button
                        onClick={() => handleDelete(bill.id)}
                        style={{ color: "red" }}
                      >
                        Delete
                      </button>
                      <button onClick={() => togglePaid(bill)}>
                        {bill.paid ? "Unmark" : "Mark as Paid"}
                      </button>
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default App;

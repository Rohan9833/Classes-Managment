import TimetableEntry from "../models/TimetableEntry.js";
import User from "../models/User.js";
import ClassDivision from "../models/ClassDivision.js";

const requirePrincipal = (req) => req.user?.role === "principal";
const isValidDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value);
const isValidTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

const parseClassPlacement = (value) => {
  const text = String(value || "").trim();
  const standardMatch = text.match(/(?:class\s*)?(\d{1,2})/i);
  const divisionMatch = text.match(/division\s+([A-C])/i);
  const parsedStandard = standardMatch ? Number(standardMatch[1]) : null;

  return {
    standard:
      parsedStandard >= 1 && parsedStandard <= 12 ? parsedStandard : null,
    division: divisionMatch ? divisionMatch[1].toUpperCase() : "A",
  };
};

const studentPlacement = (user) => {
  const parsed = parseClassPlacement(user?.className);
  const standard = Number(user?.std) || parsed.standard;
  const division = String(
    user?.division || parsed.division || "A",
  ).toUpperCase();

  return {
    standard,
    division: ["A", "B", "C"].includes(division) ? division : "A",
  };
};

const placementQuery = (user) => {
  const placement = studentPlacement(user);

  if (!placement.standard) {
    return { _id: null };
  }

  if (user?.classDivision) {
    return {
      $or: [
        { classDivision: user.classDivision },
        {
          standard: placement.standard,
          division: placement.division,
        },
      ],
    };
  }

  const className =
    "Class " + placement.standard + " - Division " + placement.division;

  return {
    $or: [
      {
        standard: placement.standard,
        division: placement.division,
      },
      {
        standard: { $exists: false },
        className,
      },
    ],
  };
};

/**
 * Returns timetable entries accessible to a parent
 * based on their linked children.
 *
 * Supports:
 * 1. ClassDivision-based students
 * 2. Students with standard/division fields
 * 3. Older records using className only
 */
const parentPlacementQuery = async (user) => {
  const parent = await User.findById(user?._id).select("children").lean();

  const children = await User.find({
    _id: { $in: parent?.children || [] },
    role: "student",
  })
    .select("classDivision className std division")
    .lean();

  if (!children.length) {
    return { _id: null };
  }

  const childQueries = children
    .map((child) => {
      const placement = studentPlacement(child);
      const alternatives = [];

      if (child.classDivision) {
        alternatives.push({
          classDivision: child.classDivision,
        });
      }

      if (placement.standard) {
        alternatives.push({
          classDivision: { $exists: false },
          standard: placement.standard,
          division: placement.division,
        });
      }

      const className = String(child.className || "").trim();

      if (className) {
        alternatives.push({
          classDivision: { $exists: false },
          standard: { $exists: false },
          className,
        });
      }

      return alternatives.length ? { $or: alternatives } : null;
    })
    .filter(Boolean);

  return childQueries.length ? { $or: childQueries } : { _id: null };
};

const publicEntry = (entry) => ({
  id: entry._id.toString(),
  date: entry.date,
  startTime: entry.startTime,
  endTime: entry.endTime,
  subject: entry.subject,
  className: entry.classDivision?.displayName || entry.className,
  classDivisionId:
    entry.classDivision?._id?.toString() ||
    entry.classDivision?.toString() ||
    "",
  standard: entry.standard ?? parseClassPlacement(entry.className).standard,
  division: entry.division || parseClassPlacement(entry.className).division,
  room: entry.room || "",
  notes: entry.notes || "",
  temporary: Boolean(entry.temporary),

  teacher: entry.teacher
    ? {
        id: entry.teacher._id.toString(),
        name: entry.teacher.name,
        email: entry.teacher.email,
        avatarUrl: entry.teacher.avatarUrl || "",
      }
    : entry.teacherName
      ? {
          id: "",
          name: entry.teacherName,
          email: "",
          avatarUrl: "",
        }
      : null,
});

/* =========================================================
   GET TIMETABLE FOR A SPECIFIC DATE
========================================================= */

export const listTimetable = async (req, res, next) => {
  try {
    const date = String(req.query.date || "");

    if (!isValidDate(date)) {
      return res.status(400).json({
        success: false,
        message: "A valid date is required.",
      });
    }

    const filter = { date };

    if (req.user?.role === "student") {
      Object.assign(filter, placementQuery(req.user));
    } else if (req.user?.role === "parent") {
      Object.assign(filter, await parentPlacementQuery(req.user));
    }

    const entries = await TimetableEntry.find(filter)
      .populate("teacher", "name email avatarUrl")
      .populate("classDivision")
      .sort({ startTime: 1, endTime: 1 });

    return res.json({
      success: true,
      date,
      entries: entries.map(publicEntry),
    });
  } catch (error) {
    next(error);
  }
};

/* =========================================================
   GET TIMETABLE FOR A DATE RANGE
========================================================= */

export const listTimetableRange = async (req, res, next) => {
  try {
    const from = String(req.query.from || "");
    const to = String(req.query.to || "");

    if (!isValidDate(from) || !isValidDate(to) || from > to) {
      return res.status(400).json({
        success: false,
        message: "Valid from and to dates are required.",
      });
    }

    const filter = {
      date: {
        $gte: from,
        $lte: to,
      },
    };

    if (req.user?.role === "student") {
      Object.assign(filter, placementQuery(req.user));
    } else if (req.user?.role === "parent") {
      Object.assign(filter, await parentPlacementQuery(req.user));
    }

    const entries = await TimetableEntry.find(filter)
      .populate("teacher", "name email avatarUrl")
      .populate("classDivision")
      .sort({ date: 1, startTime: 1 });

    return res.json({
      success: true,
      from,
      to,
      entries: entries.map(publicEntry),
    });
  } catch (error) {
    next(error);
  }
};

/* =========================================================
   CREATE TIMETABLE ENTRY
========================================================= */

export const createTimetableEntry = async (req, res, next) => {
  try {
    if (!requirePrincipal(req)) {
      return res.status(403).json({
        success: false,
        message: "Only the principal can manage the timetable.",
      });
    }

    const date = String(req.body.date || "").trim();
    const startTime = String(req.body.startTime || "").trim();
    const endTime = String(req.body.endTime || "").trim();
    const subject = String(req.body.subject || "").trim();

    let className = String(req.body.className || "").trim();

    const classDivisionId = String(req.body.classDivisionId || "").trim();

    let classDivision = null;

    if (classDivisionId) {
      classDivision = await ClassDivision.findOne({
        _id: classDivisionId,
        active: true,
      });

      if (!classDivision) {
        return res.status(400).json({
          success: false,
          message: "Select an active class division from Class Structure.",
        });
      }

      className = classDivision.displayName;
    }

    const parsedPlacement = parseClassPlacement(className);

    const placement = {
      standard:
        classDivision?.standard ||
        Number(req.body.standard) ||
        parsedPlacement.standard,

      division:
        classDivision?.division ||
        String(
          req.body.division || parsedPlacement.division || "A",
        ).toUpperCase(),
    };

    const room = String(req.body.room || "").trim();
    const notes = String(req.body.notes || "").trim();
    const teacherId = String(req.body.teacherId || "").trim();
    const teacherName = String(req.body.teacherName || "").trim();

    if (
      !classDivision ||
      !isValidDate(date) ||
      !isValidTime(startTime) ||
      !isValidTime(endTime) ||
      !subject ||
      !className
    ) {
      return res.status(400).json({
        success: false,
        message: "Date, time, subject and class are required.",
      });
    }

    if (startTime >= endTime) {
      return res.status(400).json({
        success: false,
        message: "End time must be after start time.",
      });
    }

    let teacher = null;

    if (teacherId) {
      teacher = await User.findOne({
        _id: teacherId,
        role: "teacher",
      });

      if (!teacher) {
        return res.status(400).json({
          success: false,
          message: "Selected teacher was not found.",
        });
      }
    }

    const temporary = Boolean(req.body.temporary);

    const entry = await TimetableEntry.create({
      date,
      startTime,
      endTime,
      subject,
      className,
      classDivision: classDivision?._id || null,
      standard: placement.standard,
      division: placement.division,
      room,
      notes,
      temporary,
      teacher: teacher?._id || null,
      teacherName: teacher ? "" : teacherName,
      createdBy: req.user._id,
    });

    await entry.populate("teacher", "name email avatarUrl");
    await entry.populate("classDivision");

    return res.status(201).json({
      success: true,
      message: "Lecture added to the timetable.",
      entry: publicEntry(entry),
    });
  } catch (error) {
    next(error);
  }
};

/* =========================================================
   UPDATE TIMETABLE ENTRY
========================================================= */

export const updateTimetableEntry = async (req, res, next) => {
  try {
    if (!requirePrincipal(req)) {
      return res.status(403).json({
        success: false,
        message: "Only the principal can manage the timetable.",
      });
    }

    const entry = await TimetableEntry.findById(req.params.id);

    if (!entry) {
      return res.status(404).json({
        success: false,
        message: "Lecture not found.",
      });
    }

    const fields = [
      "date",
      "startTime",
      "endTime",
      "subject",
      "className",
      "room",
      "notes",
      "teacherName",
    ];

    if (
      req.body.className !== undefined &&
      req.body.classDivisionId === undefined
    ) {
      return res.status(400).json({
        success: false,
        message: "Choose a class division from Class Structure.",
      });
    }

    if (req.body.classDivisionId !== undefined) {
      const selected = await ClassDivision.findOne({
        _id: req.body.classDivisionId,
        active: true,
      });

      if (!selected) {
        return res.status(400).json({
          success: false,
          message: "Select an active class division from Class Structure.",
        });
      }

      entry.classDivision = selected._id;
      entry.className = selected.displayName;
      entry.standard = selected.standard;
      entry.division = selected.division;
    }

    if (req.body.temporary !== undefined) {
      entry.temporary = Boolean(req.body.temporary);
    }

    if (req.body.standard !== undefined) {
      entry.standard = Number(req.body.standard) || null;
    }

    if (req.body.division !== undefined) {
      entry.division = String(req.body.division || "A").toUpperCase();
    }

    if (
      req.body.className !== undefined &&
      req.body.classDivisionId === undefined &&
      req.body.standard === undefined
    ) {
      entry.standard = parseClassPlacement(req.body.className).standard;
    }

    if (
      req.body.className !== undefined &&
      req.body.classDivisionId === undefined &&
      req.body.division === undefined
    ) {
      entry.division = parseClassPlacement(req.body.className).division;
    }

    for (const field of fields) {
      if (
        req.body[field] !== undefined &&
        !(field === "className" && req.body.classDivisionId !== undefined)
      ) {
        entry[field] = String(req.body[field]).trim();
      }
    }

    if (
      !isValidDate(entry.date) ||
      !isValidTime(entry.startTime) ||
      !isValidTime(entry.endTime) ||
      !entry.subject ||
      !entry.className
    ) {
      return res.status(400).json({
        success: false,
        message: "Date, time, subject and class are required.",
      });
    }

    if (entry.startTime >= entry.endTime) {
      return res.status(400).json({
        success: false,
        message: "End time must be after start time.",
      });
    }

    if (req.body.teacherId !== undefined) {
      const teacherId = String(req.body.teacherId || "").trim();

      entry.teacher = teacherId
        ? (
            await User.findOne({
              _id: teacherId,
              role: "teacher",
            })
          )?._id || null
        : null;

      if (teacherId && !entry.teacher) {
        return res.status(400).json({
          success: false,
          message: "Selected teacher was not found.",
        });
      }

      if (teacherId) {
        entry.teacherName = "";
      }
    } else if (req.body.teacherName !== undefined) {
      entry.teacher = null;
    }

    await entry.save();

    await entry.populate("teacher", "name email avatarUrl");
    await entry.populate("classDivision");

    return res.json({
      success: true,
      message: "Lecture updated.",
      entry: publicEntry(entry),
    });
  } catch (error) {
    next(error);
  }
};

/* =========================================================
   CLEAR CLASS TIMETABLE
========================================================= */

export const clearClassTimetable = async (req, res, next) => {
  try {
    if (!requirePrincipal(req)) {
      return res.status(403).json({
        success: false,
        message: "Only the principal can manage the timetable.",
      });
    }

    const classDivisionId = String(req.query.classDivisionId || "").trim();

    if (classDivisionId) {
      const divisionDoc = await ClassDivision.findOne({
        _id: classDivisionId,
        active: true,
      });

      if (!divisionDoc) {
        return res.status(400).json({
          success: false,
          message: "Select a valid class division.",
        });
      }

      const result = await TimetableEntry.deleteMany({
        classDivision: divisionDoc._id,
      });

      return res.json({
        success: true,
        message: `Cleared ${result.deletedCount} timetable entries for ${divisionDoc.displayName}.`,
        deletedCount: result.deletedCount,
      });
    }

    const standard = String(req.query.standard || "").trim();

    const division = String(req.query.division || "")
      .trim()
      .toUpperCase();

    if (!/^([1-9]|1[0-2])$/.test(standard) || !division) {
      return res.status(400).json({
        success: false,
        message:
          "Select a valid standard and division before clearing the timetable.",
      });
    }

    const className = "Class " + standard + " - Division " + division;

    const result = await TimetableEntry.deleteMany({
      $or: [
        {
          standard: Number(standard),
          division,
        },
        {
          standard: { $exists: false },
          className,
        },
      ],
    });

    return res.json({
      success: true,
      message:
        "Cleared " +
        result.deletedCount +
        " timetable entries for Class " +
        standard +
        ", Division " +
        division +
        ".",
      deletedCount: result.deletedCount,
    });
  } catch (error) {
    next(error);
  }
};

/* =========================================================
   DELETE TIMETABLE ENTRY
========================================================= */

export const deleteTimetableEntry = async (req, res, next) => {
  try {
    if (!requirePrincipal(req)) {
      return res.status(403).json({
        success: false,
        message: "Only the principal can manage the timetable.",
      });
    }

    const entry = await TimetableEntry.findByIdAndDelete(req.params.id);

    if (!entry) {
      return res.status(404).json({
        success: false,
        message: "Lecture not found.",
      });
    }

    return res.json({
      success: true,
      message: "Lecture removed from the timetable.",
    });
  } catch (error) {
    next(error);
  }
};

/* =========================================================
   LIST TIMETABLE TEACHERS
========================================================= */

export const listTimetableTeachers = async (req, res, next) => {
  try {
    if (!requirePrincipal(req)) {
      return res.status(403).json({
        success: false,
        message: "Only the principal can view timetable teachers.",
      });
    }

    const teachers = await User.find({
      role: "teacher",
    })
      .select("name email avatarUrl")
      .sort({ name: 1 })
      .lean();

    return res.json({
      success: true,
      teachers: teachers.map((t) => ({
        id: t._id.toString(),
        name: t.name,
        email: t.email,
        avatarUrl: t.avatarUrl || "",
      })),
    });
  } catch (error) {
    next(error);
  }
};

/* =========================================================
   CREATE WEEKLY TIMETABLE TEMPLATE
========================================================= */

export const createWeeklyTimetableTemplate = async (req, res, next) => {
  try {
    if (!requirePrincipal(req)) {
      return res.status(403).json({
        success: false,
        message: "Only the principal can manage the timetable.",
      });
    }

    const startDate = String(req.body.startDate || "").trim();

    const weeks = Number(req.body.weeks || 52);

    const slots = Array.isArray(req.body.entries) ? req.body.entries : [];

    if (!isValidDate(startDate)) {
      return res.status(400).json({
        success: false,
        message: "Choose a valid start date.",
      });
    }

    if (!Number.isInteger(weeks) || weeks < 1 || weeks > 53) {
      return res.status(400).json({
        success: false,
        message: "The timetable duration must be between 1 and 53 weeks.",
      });
    }

    if (!slots.length || slots.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Add at least one lecture to the weekly timetable.",
      });
    }

    const prepared = [];

    for (const [index, slot] of slots.entries()) {
      const dayOfWeek = Number(slot.dayOfWeek);

      const startTime = String(slot.startTime || "").trim();

      const endTime = String(slot.endTime || "").trim();

      const subject = String(slot.subject || "").trim();

      let className = String(slot.className || "").trim();

      const classDivisionId = String(slot.classDivisionId || "").trim();

      let classDivision = null;

      if (classDivisionId) {
        classDivision = await ClassDivision.findOne({
          _id: classDivisionId,
          active: true,
        });

        if (!classDivision) {
          return res.status(400).json({
            success: false,
            message: `Class division for weekly lecture ${index + 1} is not active.`,
          });
        }

        className = classDivision.displayName;
      }

      const parsedPlacement = parseClassPlacement(className);

      const standard =
        classDivision?.standard ||
        Number(slot.standard) ||
        parsedPlacement.standard;

      const division =
        classDivision?.division ||
        String(slot.division || parsedPlacement.division || "A").toUpperCase();

      const room = String(slot.room || "").trim();
      const notes = String(slot.notes || "").trim();

      const teacherId = String(slot.teacherId || "").trim();

      const teacherName = String(slot.teacherName || "").trim();

      if (
        !Number.isInteger(dayOfWeek) ||
        dayOfWeek < 0 ||
        dayOfWeek > 6 ||
        !isValidTime(startTime) ||
        !isValidTime(endTime) ||
        startTime >= endTime ||
        !subject ||
        !classDivision ||
        !className
      ) {
        return res.status(400).json({
          success: false,
          message: `Check the day, time, subject and configured class division for weekly lecture ${index + 1}.`,
        });
      }

      let teacher = null;

      if (teacherId) {
        teacher = await User.findOne({
          _id: teacherId,
          role: "teacher",
        })
          .select("_id")
          .lean();

        if (!teacher) {
          return res.status(400).json({
            success: false,
            message: `Teacher for weekly lecture ${index + 1} was not found.`,
          });
        }
      }

      prepared.push({
        dayOfWeek,
        startTime,
        endTime,
        subject,
        className,
        classDivision: classDivision?._id || null,
        standard,
        division,
        room,
        notes,
        teacher: teacher?._id || null,
        teacherName: teacher ? "" : teacherName,
      });
    }

    const start = new Date(startDate + "T00:00:00.000Z");

    const end = new Date(start);

    end.setUTCDate(end.getUTCDate() + weeks * 7 - 1);

    const endDate = end.toISOString().slice(0, 10);

    const occurrences = [];

    for (let week = 0; week < weeks; week += 1) {
      for (const slot of prepared) {
        const date = new Date(start);

        date.setUTCDate(date.getUTCDate() + week * 7);

        const offset = (slot.dayOfWeek - date.getUTCDay() + 7) % 7;

        date.setUTCDate(date.getUTCDate() + offset);

        const dateString = date.toISOString().slice(0, 10);

        if (dateString < startDate || dateString > endDate) {
          continue;
        }

        occurrences.push({
          date: dateString,
          startTime: slot.startTime,
          endTime: slot.endTime,
          subject: slot.subject,
          className: slot.className,
          classDivision: slot.classDivision,
          standard: slot.standard,
          division: slot.division,
          room: slot.room,
          notes: slot.notes,
          temporary: false,
          teacher: slot.teacher,
          teacherName: slot.teacherName,
          createdBy: req.user._id,
        });
      }
    }

    if (!occurrences.length) {
      return res.status(400).json({
        success: false,
        message: "No timetable occurrences fall within the selected period.",
      });
    }

    await TimetableEntry.insertMany(occurrences, { ordered: true });

    return res.status(201).json({
      success: true,
      message: `Weekly timetable applied through ${endDate}.`,
      startDate,
      endDate,
      weeks,
      createdCount: occurrences.length,
    });
  } catch (error) {
    next(error);
  }
};

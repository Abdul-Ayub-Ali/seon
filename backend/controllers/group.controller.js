import * as groupService from "../services/group.service.js";
import userModel from "../models/user.model.js";
import { validationResult } from "express-validator";

const getUserRoom = (email = "") => `user:${String(email).trim().toLowerCase()}`;
const getGroupRoom = (groupId) => `group:${groupId}`;

const emitToUserEmails = (req, eventName, userEmails = [], payload = {}) => {
  const io = req.app.get("io");

  if (!io) {
    return;
  }

  userEmails.filter(Boolean).forEach((email) => {
    io.to(getUserRoom(email)).emit(eventName, payload);
  });
};

const emitGroupUpdate = (req, group) => {
  const io = req.app.get("io");

  if (!io || !group?._id) {
    return;
  }

  const payloadGroup =
    typeof group.toObject === "function" ? group.toObject() : group;
  const groupId = payloadGroup._id?.toString?.() || payloadGroup._id;
  const memberEmails = (payloadGroup.members || [])
    .map((member) =>
      typeof member === "object" ? member?.email : null,
    )
    .filter(Boolean);

  io.to(getGroupRoom(groupId)).emit("group-updated", { group: payloadGroup });

  memberEmails.forEach((email) => {
    io.to(getUserRoom(email)).emit("group-updated", { group: payloadGroup });
  });
};

const emitGroupRemoved = (req, { groupId, userEmails = [], reason = "removed" }) => {
  if (!groupId) {
    return;
  }

  const payload = { groupId, reason };
  emitToUserEmails(req, "group-removed", userEmails, payload);
};

export const createGroup = async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { groupName } = req.body;
    const loggedInUser = await userModel.findOne({ email: req.user.email });
    const userId = loggedInUser._id;

    const newGroup = await groupService.createGroup({
      name: groupName,
      userId,
    });
    const populatedGroup = await groupService.getGroupById({
      groupId: newGroup._id,
    });

    emitGroupUpdate(req, populatedGroup);

    res.status(201).json(populatedGroup);
  } catch (err) {
    console.log(err);
    res.status(400).send(err.message);
  }
};

export const getAllGroup = async (req, res) => {
  try {
    const loggedInUser = await userModel.findOne({
      email: req.user.email,
    });

    const allUserGroups = await groupService.getAllGroupByUserId({
      userId: loggedInUser._id,
    });

    return res.status(200).json({
      groups: allUserGroups,
    });
  } catch (err) {
    console.log(err);
    res.status(400).json({ error: err.message });
  }
};

export const addUserToGroup = async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { groupId, users } = req.body;

    const loggedInUser = await userModel.findOne({
      email: req.user.email,
    });

    const group = await groupService.addUsersToGroup({
      groupId,
      users,
      userId: loggedInUser._id,
    });

    emitGroupUpdate(req, group);

    return res.status(200).json({
      group,
    });
  } catch (err) {
    console.log(err);
    res.status(400).json({ error: err.message });
  }
};

export const joinGroup = async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { groupId } = req.body;
    const loggedInUser = await userModel.findOne({ email: req.user.email });

    const group = await groupService.joinGroupById({
      groupId,
      userId: loggedInUser._id,
    });

    emitGroupUpdate(req, group);

    return res.status(200).json({ group });
  } catch (err) {
    console.log(err);
    res.status(400).json({ error: err.message });
  }
};

export const inviteUserByEmail = async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { groupId, email } = req.body;
    const loggedInUser = await userModel.findOne({ email: req.user.email });

    const group = await groupService.inviteUserByEmail({
      groupId,
      ownerId: loggedInUser._id,
      email,
    });

    emitGroupUpdate(req, group);

    return res.status(200).json({ group });
  } catch (err) {
    console.log(err);
    res.status(400).json({ error: err.message });
  }
};

export const kickUserFromGroup = async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { groupId, userId } = req.body;
    const loggedInUser = await userModel.findOne({ email: req.user.email });
    const removedUser = await userModel.findById(userId).select("email");

    const group = await groupService.kickUserFromGroup({
      groupId,
      ownerId: loggedInUser._id,
      userIdToRemove: userId,
    });

    emitGroupUpdate(req, group);
    emitToUserEmails(req, "group-member-removed", group?.members?.map((member) => member?.email), {
      groupId: group._id?.toString?.() || group._id,
      memberEmail: removedUser?.email || "",
      reason: "removed",
    });
    emitGroupRemoved(req, {
      groupId,
      userEmails: removedUser?.email ? [removedUser.email] : [],
      reason: "removed",
    });

    return res.status(200).json({ group });
  } catch (err) {
    console.log(err);
    res.status(400).json({ error: err.message });
  }
};

export const leaveGroup = async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { groupId } = req.body;
    const loggedInUser = await userModel.findOne({ email: req.user.email });

    const group = await groupService.leaveGroup({
      groupId,
      userId: loggedInUser._id,
    });

    emitGroupUpdate(req, group);
    emitToUserEmails(req, "group-member-left", group?.members?.map((member) => member?.email), {
      groupId: group._id?.toString?.() || group._id,
      memberEmail: req.user.email,
      reason: "left",
    });
    emitGroupRemoved(req, {
      groupId,
      userEmails: [req.user.email],
      reason: "left",
    });

    return res.status(200).json({ group });
  } catch (err) {
    console.log(err);
    res.status(400).json({ error: err.message });
  }
};

export const getGroupById = async (req, res) => {
  const { groupId } = req.params;

  try {
    const group = await groupService.getGroupById({ groupId });

    return res.status(200).json({
      group,
    });
  } catch (err) {
    console.log(err);
    res.status(400).json({ error: err.message });
  }
};

export const updateGroupName = async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { groupId, groupName } = req.body;
    const loggedInUser = await userModel.findOne({ email: req.user.email });

    const group = await groupService.updateGroupName({
      groupId,
      ownerId: loggedInUser._id,
      groupName,
    });

    emitGroupUpdate(req, group);

    return res.status(200).json({ group });
  } catch (err) {
    console.log(err);
    res.status(400).json({ error: err.message });
  }
};

export const regenerateGroupCode = async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { groupId } = req.body;
    const loggedInUser = await userModel.findOne({ email: req.user.email });

    const group = await groupService.regenerateGroupCode({
      groupId,
      ownerId: loggedInUser._id,
    });

    emitGroupUpdate(req, group);

    return res.status(200).json({ group });
  } catch (err) {
    console.log(err);
    res.status(400).json({ error: err.message });
  }
};

export const deleteGroup = async (req, res) => {
  const { groupId } = req.params;

  try {
    const loggedInUser = await userModel.findOne({ email: req.user.email });
    const existingGroup = await groupService.getGroupById({ groupId });

    const group = await groupService.deleteGroup({
      groupId,
      ownerId: loggedInUser._id,
    });

    emitGroupRemoved(req, {
      groupId,
      userEmails: (existingGroup?.members || []).map((member) => member?.email),
      reason: "deleted",
    });

    return res.status(200).json({ group });
  } catch (err) {
    console.log(err);
    res.status(400).json({ error: err.message });
  }
};

export const updateFileTree = async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { groupId, fileTree } = req.body;

    const group = await groupService.updateFileTree({
      groupId,
      fileTree,
    });

    return res.status(200).json({
      group,
    });
  } catch (err) {
    console.log(err);
    res.status(400).json({ error: err.message });
  }
};

import crypto from "crypto";
import mongoose from "mongoose";
import groupModel from "../models/group.model.js";
import userModel from "../models/user.model.js";

const normalizeGroupCode = (groupCode = "") =>
  String(groupCode).trim().toUpperCase();

const buildGroupQuery = (groupIdOrCode) => {
  const normalizedInput = String(groupIdOrCode || "").trim();

  if (!normalizedInput) {
    return null;
  }

  const queries = [];

  if (mongoose.Types.ObjectId.isValid(normalizedInput)) {
    queries.push({ _id: normalizedInput });
  }

  queries.push({ groupCode: normalizeGroupCode(normalizedInput) });

  if (queries.length === 1) {
    return queries[0];
  }

  return { $or: queries };
};

const generateUniqueGroupCode = async () => {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const groupCode = crypto.randomBytes(4).toString("hex").toUpperCase();
    const existingGroup = await groupModel.exists({ groupCode });

    if (!existingGroup) {
      return groupCode;
    }
  }

  throw new Error("Failed to generate a unique group ID");
};

const ensureGroupCode = async (group) => {
  if (!group) {
    return group;
  }

  if (group.groupCode) {
    group.groupCode = normalizeGroupCode(group.groupCode);
    return group;
  }

  group.groupCode = await generateUniqueGroupCode();
  await group.save();
  return group;
};

const populateGroup = async (group) => {
  if (!group) {
    return group;
  }

  await ensureGroupCode(group);
  return group.populate("members owner");
};

const findGroupByIdentifier = async (groupIdOrCode) => {
  const query = buildGroupQuery(groupIdOrCode);

  if (!query) {
    return null;
  }

  return groupModel.findOne(query);
};

export const createGroup = async ({ name, userId }) => {
  if (!name) {
    throw new Error("Name is required");
  }
  if (!userId) {
    throw new Error("UserId is required");
  }

  let group;
  try {
    group = await groupModel.create({
      groupName: name,
      owner: userId,
      groupCode: await generateUniqueGroupCode(),
      members: [userId],
    });
  } catch (error) {
    if (error.code === 11000) {
      throw new Error("Group name already exists");
    }
    throw error;
  }

  return group;
};

export const joinGroupById = async ({ groupId, userId }) => {
  if (!groupId) {
    throw new Error("groupId is required");
  }

  if (!userId) {
    throw new Error("userId is required");
  }

  const group = await findGroupByIdentifier(groupId);
  if (!group) {
    throw new Error("Group not found");
  }

  if (group.members.some((member) => member.toString() === userId.toString())) {
    return await populateGroup(group);
  }

  group.members.push(userId);
  await group.save();

  return await populateGroup(group);
};

export const inviteUserByEmail = async ({ groupId, ownerId, email }) => {
  if (!groupId) {
    throw new Error("groupId is required");
  }

  if (!mongoose.Types.ObjectId.isValid(groupId)) {
    throw new Error("Invalid groupId");
  }

  if (!ownerId) {
    throw new Error("ownerId is required");
  }

  if (!mongoose.Types.ObjectId.isValid(ownerId)) {
    throw new Error("Invalid ownerId");
  }

  if (!email) {
    throw new Error("Email is required");
  }

  const group = await findGroupByIdentifier(groupId);
  if (!group) {
    throw new Error("Group not found");
  }

  if (group.owner.toString() !== ownerId.toString()) {
    throw new Error("Only the group owner can invite collaborators");
  }

  const user = await userModel.findOne({ email: email.toLowerCase().trim() });
  if (!user) {
    throw new Error("No user found with that email");
  }

  if (
    group.members.some((member) => member.toString() === user._id.toString())
  ) {
    return await populateGroup(group);
  }

  group.members.push(user._id);
  await group.save();

  return await populateGroup(group);
};

export const kickUserFromGroup = async ({
  groupId,
  ownerId,
  userIdToRemove,
}) => {
  if (!groupId) {
    throw new Error("groupId is required");
  }

  if (!mongoose.Types.ObjectId.isValid(groupId)) {
    throw new Error("Invalid groupId");
  }

  if (!ownerId) {
    throw new Error("ownerId is required");
  }

  if (!mongoose.Types.ObjectId.isValid(ownerId)) {
    throw new Error("Invalid ownerId");
  }

  if (!userIdToRemove) {
    throw new Error("userIdToRemove is required");
  }

  if (!mongoose.Types.ObjectId.isValid(userIdToRemove)) {
    throw new Error("Invalid userIdToRemove");
  }

  const group = await findGroupByIdentifier(groupId);
  if (!group) {
    throw new Error("Group not found");
  }

  if (group.owner.toString() !== ownerId.toString()) {
    throw new Error("Only the group owner can remove collaborators");
  }

  if (group.owner.toString() === userIdToRemove.toString()) {
    throw new Error("Owner cannot remove themselves");
  }

  if (
    !group.members.some(
      (member) => member.toString() === userIdToRemove.toString(),
    )
  ) {
    throw new Error("User is not a collaborator in this group");
  }

  const updatedGroup = await groupModel
    .findByIdAndUpdate(
      group._id,
      {
        $pull: {
          members: userIdToRemove,
        },
      },
      { new: true },
    )
    .populate("members owner");

  return await populateGroup(updatedGroup);
};

export const getAllGroupByUserId = async ({ userId }) => {
  if (!userId) {
    throw new Error("UserId is required");
  }

  const allUserGroups = await groupModel
    .find({
      members: userId,
    })
    .populate("members owner");

  await Promise.all(allUserGroups.map((group) => ensureGroupCode(group)));

  return allUserGroups;
};

export const addUsersToGroup = async ({ groupId, users, userId }) => {
  if (!groupId) {
    throw new Error("groupId is required");
  }

  if (!mongoose.Types.ObjectId.isValid(groupId)) {
    throw new Error("Invalid groupId");
  }

  if (!users) {
    throw new Error("users are required");
  }

  if (
    !Array.isArray(users) ||
    users.some((userId) => !mongoose.Types.ObjectId.isValid(userId))
  ) {
    throw new Error("Invalid userId(s) in users array");
  }

  if (!userId) {
    throw new Error("userId is required");
  }

  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new Error("Invalid userId");
  }

  const groupQuery = buildGroupQuery(groupId);

  if (!groupQuery) {
    throw new Error("groupId is required");
  }

  const group = await groupModel.findOne({
    ...groupQuery,
    members: userId,
  });

  if (!group) {
    throw new Error("User not belong to this group");
  }

  const updatedGroup = await groupModel.findOneAndUpdate(
    {
      _id: group._id,
    },
    {
      $addToSet: {
        members: {
          $each: users,
        },
      },
    },
    {
      new: true,
    },
  );

  return await populateGroup(updatedGroup);
};

export const getGroupById = async ({ groupId }) => {
  if (!groupId) {
    throw new Error("groupId is required");
  }

  if (!mongoose.Types.ObjectId.isValid(groupId)) {
    const group = await findGroupByIdentifier(groupId);

    if (!group) {
      throw new Error("Group not found");
    }

    return await populateGroup(group);
  }

  const group = await findGroupByIdentifier(groupId);

  if (!group) {
    throw new Error("Group not found");
  }

  return await populateGroup(group);
};

export const updateGroupName = async ({ groupId, ownerId, groupName }) => {
  if (!groupId) {
    throw new Error("groupId is required");
  }

  if (!mongoose.Types.ObjectId.isValid(groupId)) {
    throw new Error("Invalid groupId");
  }

  if (!ownerId) {
    throw new Error("ownerId is required");
  }

  if (!groupName?.trim()) {
    throw new Error("Group name is required");
  }

  const group = await findGroupByIdentifier(groupId);
  if (!group) {
    throw new Error("Group not found");
  }

  if (group.owner.toString() !== ownerId.toString()) {
    throw new Error("Only the group owner can rename the room");
  }

  try {
    group.groupName = groupName.trim();
    await group.save();
    return await populateGroup(group);
  } catch (error) {
    if (error.code === 11000) {
      throw new Error("Group name already exists");
    }
    throw error;
  }
};

export const deleteGroup = async ({ groupId, ownerId }) => {
  if (!groupId) {
    throw new Error("groupId is required");
  }

  if (!mongoose.Types.ObjectId.isValid(groupId)) {
    throw new Error("Invalid groupId");
  }

  if (!ownerId) {
    throw new Error("ownerId is required");
  }

  if (!mongoose.Types.ObjectId.isValid(ownerId)) {
    throw new Error("Invalid ownerId");
  }

  const group = await findGroupByIdentifier(groupId);
  if (!group) {
    throw new Error("Group not found");
  }

  if (group.owner.toString() !== ownerId.toString()) {
    throw new Error("Only the group owner can delete the room");
  }

  await groupModel.deleteOne({ _id: group._id });

  return { _id: group._id, deleted: true };
};

export const leaveGroup = async ({ groupId, userId }) => {
  if (!groupId) {
    throw new Error("groupId is required");
  }

  if (!userId) {
    throw new Error("userId is required");
  }

  const group = await findGroupByIdentifier(groupId);

  if (!group) {
    throw new Error("Group not found");
  }

  if (group.owner.toString() === userId.toString()) {
    throw new Error("Owner cannot leave the room. Delete the room instead.");
  }

  if (!group.members.some((member) => member.toString() === userId.toString())) {
    throw new Error("You are not a member of this group");
  }

  const updatedGroup = await groupModel
    .findByIdAndUpdate(
      group._id,
      {
        $pull: {
          members: userId,
        },
      },
      { new: true },
    )
    .populate("members owner");

  return await populateGroup(updatedGroup);
};

export const regenerateGroupCode = async ({ groupId, ownerId }) => {
  if (!groupId) {
    throw new Error("groupId is required");
  }

  if (!ownerId) {
    throw new Error("ownerId is required");
  }

  if (!mongoose.Types.ObjectId.isValid(ownerId)) {
    throw new Error("Invalid ownerId");
  }

  const group = await findGroupByIdentifier(groupId);

  if (!group) {
    throw new Error("Group not found");
  }

  if (group.owner.toString() !== ownerId.toString()) {
    throw new Error("Only the group owner can regenerate the room ID");
  }

  group.groupCode = await generateUniqueGroupCode();
  await group.save();

  return await populateGroup(group);
};

export const updateFileTree = async ({ groupId, fileTree }) => {
  if (!groupId) {
    throw new Error("groupId is required");
  }

  if (!mongoose.Types.ObjectId.isValid(groupId)) {
    throw new Error("Invalid groupId");
  }

  if (!fileTree) {
    throw new Error("fileTree is required");
  }

  const group = await groupModel.findOneAndUpdate(
    {
      _id: groupId,
    },
    {
      fileTree,
    },
    {
      new: true,
    },
  );

  return group;
};

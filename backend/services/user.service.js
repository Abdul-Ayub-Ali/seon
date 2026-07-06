import mongoose from "mongoose";
import DirectChat from "../models/directChat.model.js";
import groupModel from "../models/group.model.js";
import Message from "../models/message.model.js";
import userModel from "../models/user.model.js";

const normalizeEmail = (email = "") => String(email).trim().toLowerCase();

export const createUser = async ({ name, email, password }) => {
  if (!name || !email || !password) {
    throw new Error("Name, Email, and password are required");
  }

  const hashedPassword = await userModel.hashPassword(password);

  const user = await userModel.create({
    name,
    email,
    password: hashedPassword,
  });

  return user;
};

export const getAllUsers = async ({ userId }) => {
  const users = await userModel.find({
    _id: { $ne: userId },
  });
  return users;
};

export const getUserProfile = async ({ userId, email }) => {
  const user = await userModel.findOne({
    _id: userId,
    email,
  });

  if (!user) {
    const error = new Error("Account no longer exists");
    error.code = "USER_DELETED";
    throw error;
  }

  return user;
};

export const deleteUserAccount = async ({ userId, email }) => {
  if (!userId) {
    throw new Error("UserId is required");
  }

  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new Error("Invalid userId");
  }

  const normalizedEmail = normalizeEmail(email);
  const user = await userModel.findById(userId).select("email");

  if (!user) {
    const error = new Error("Account no longer exists");
    error.code = "USER_DELETED";
    throw error;
  }

  const ownedGroups = await groupModel.find({ owner: userId }).populate("members owner");
  const memberGroups = await groupModel
    .find({
      members: userId,
      owner: { $ne: userId },
    })
    .populate("members owner");

  const directChats = await DirectChat.find({
    participants: normalizedEmail,
  });

  const ownedGroupIds = ownedGroups.map((group) => group._id);
  const memberGroupIds = memberGroups.map((group) => group._id);
  const directChatCounterpartEmails = directChats
    .map((chat) => chat.participants.find((participant) => participant !== normalizedEmail))
    .filter(Boolean);

  if (ownedGroupIds.length) {
    await Message.deleteMany({
      groupId: { $in: ownedGroupIds },
    });

    await groupModel.deleteMany({
      _id: { $in: ownedGroupIds },
    });
  }

  if (memberGroupIds.length) {
    await groupModel.updateMany(
      {
        _id: { $in: memberGroupIds },
      },
      {
        $pull: {
          members: userId,
        },
      },
    );
  }

  await Message.deleteMany({
    $or: [
      { senderEmail: normalizedEmail },
      { recipientEmail: normalizedEmail },
    ],
  });

  if (directChats.length) {
    await DirectChat.deleteMany({
      participants: normalizedEmail,
    });
  }

  await userModel.deleteOne({ _id: userId });

  const remainingGroups = memberGroupIds.length
    ? await groupModel
        .find({
          _id: { $in: memberGroupIds },
        })
        .populate("members owner")
    : [];

  return {
    deletedUser: {
      _id: user._id.toString(),
      email: normalizedEmail,
    },
    ownedGroups,
    remainingGroups,
    directChatCounterpartEmails,
  };
};
